#include "presence.h"
#include <stdio.h>
#include <string.h>
#include <time.h>
#include "esp_timer.h"
#include "esp_netif_net_stack.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "lwip/netif.h"
#include "lwip/etharp.h"
#include "nvs.h"
#ifdef HAVE_FAMILY_PHONES    // set by CMakeLists.txt when the file exists
#include "family_phones.h"     // private, never committed: #define FAMILY {"Name", {0x02,0,0,0,0,1}}, ...
#else
#define FAMILY
#endif

#define LEAVE_US (15LL * 60 * 1000000)

static struct phone { const char *name; uint8_t mac[6]; volatile int64_t seen; volatile uint32_t ip; } s_phone[] = {FAMILY {NULL}};
#define PHONES ((int)(sizeof s_phone / sizeof s_phone[0]) - 1)
#define DEVS 48
static uint8_t s_dev[DEVS][6], s_ours[DEVS][6];          // seen since the start; the home's own (saved)
static volatile int s_ndev, s_nours = -1, s_unknown, s_new;   // s_nours -1 = the family has not told us yet
static struct netif *s_lwip;
static netif_input_fn s_next;

static bool in(uint8_t (*list)[6], int n, const uint8_t *mac) { for (int i = 0; i < n; i++) if (!memcmp(list[i], mac, 6)) return true; return false; }
static void other_device(const uint8_t *mac)              // a device that is not a family phone
{
    if (mac[0] & 1 || in(s_dev, s_ndev, mac) || s_ndev == DEVS) return;
    memcpy(s_dev[s_ndev], mac, 6); s_ndev++;
    if (s_nours >= 0 && !in(s_ours, s_nours, mac)) { s_unknown++; s_new++; }
}

// Every packet that reaches Board B passes here first. Any packet from a family phone means it is home.
static err_t on_packet(struct pbuf *p, struct netif *n)
{
    if (p->len >= 42) {
        const uint8_t *e = p->payload;                 // to[6] from[6] type[2] ...
        bool family = false;
        for (int i = 0; i < PHONES; i++) {
            if (memcmp(e + 6, s_phone[i].mac, 6)) continue;
            family = true;
            portDISABLE_INTERRUPTS(); s_phone[i].seen = esp_timer_get_time(); portENABLE_INTERRUPTS();
            if (e[12] == 8 && e[13] == 6) { uint32_t ip; memcpy(&ip, e + 28, 4); if (ip) s_phone[i].ip = ip; }   // ARP: sender's address
        }
        if (!family) other_device(e + 6);
    }
    return s_next(p, n);
}

static int64_t seen_at(int i) { portDISABLE_INTERRUPTS(); int64_t t = s_phone[i].seen; portENABLE_INTERRUPTS(); return t; }
static bool home(int i) { int64_t t = seen_at(i); return t && esp_timer_get_time() - t < LEAVE_US; }

static esp_err_t ask(void *arg) { ip4_addr_t a = {.addr = (uint32_t)arg}; etharp_request(s_lwip, &a); return ESP_OK; }
static esp_err_t hook(void *arg) { s_next = s_lwip->input; s_lwip->input = on_packet; return ESP_OK; }

static esp_err_t learn(void *arg)                         // runs in the network task, like on_packet
{
    int n = s_nours < 0 ? 0 : s_nours;
    for (int i = 0; i < s_ndev && n < DEVS; i++) if (!in(s_ours, n, s_dev[i])) memcpy(s_ours[n++], s_dev[i], 6);
    s_nours = n; s_unknown = s_new = 0;
    return ESP_OK;
}
void presence_learn_devices(void)
{
    nvs_handle_t h;
    if (!s_lwip) return;
    esp_netif_tcpip_exec(learn, NULL);
    if (nvs_open("guard", NVS_READWRITE, &h) == ESP_OK) { nvs_set_blob(h, "ours", s_ours, s_nours * 6); nvs_commit(h); nvs_close(h); }
}
bool presence_new_device(void) { if (s_new <= 0) return false; s_new--; return true; }

static void finder(void *arg)    // 10 questions a second: known phones every 5 s, and the whole network in turn (about 30 s)
{
    int host = 1;
    for (int k = 0;; k++) {
        vTaskDelay(pdMS_TO_TICKS(100));
        uint32_t me = ntohl(netif_ip4_addr(s_lwip)->addr), target = 0;
        if (!me) continue;
        int i = k % 50;
        if (i < PHONES && s_phone[i].ip) target = s_phone[i].ip;
        else { host = host % 254 + 1; target = htonl((me & 0xffffff00) | host); }
        if (target != netif_ip4_addr(s_lwip)->addr) esp_netif_tcpip_exec(ask, (void *)target);
    }
}

void presence_start(esp_netif_t *netif)
{
    nvs_handle_t h; size_t size = sizeof s_ours;
    if (nvs_open("guard", NVS_READONLY, &h) == ESP_OK) { if (nvs_get_blob(h, "ours", s_ours, &size) == ESP_OK) s_nours = size / 6; nvs_close(h); }
    s_lwip = esp_netif_get_netif_impl(netif);
    esp_netif_tcpip_exec(hook, NULL);
    xTaskCreate(finder, "presence", 2560, NULL, 2, NULL);
}

int presence_family_home(void)
{
    if (!PHONES) return -1;
    for (int i = 0; i < PHONES; i++) if (home(i)) return 1;
    return esp_timer_get_time() < LEAVE_US ? -1 : 0;     // after a restart, wait the full 15 minutes before saying "all left"
}

void presence_json(char *out, int size)
{
    int n = snprintf(out, size, "{\"anyFamilyHome\":%s,\"people\":[", presence_family_home() == 1 ? "true" : "false");
    for (int i = 0; i < PHONES && n < size; i++) {
        char ts[32] = "null"; int64_t t = seen_at(i);
        time_t w = time(NULL) - (esp_timer_get_time() - t) / 1000000; struct tm l; localtime_r(&w, &l);
        if (t && l.tm_year >= 126) strftime(ts, sizeof ts, "\"%Y-%m-%dT%H:%M:%S+05:30\"", &l);
        n += snprintf(out + n, size - n, "%s{\"name\":\"%s\",\"home\":%s,\"lastSeen\":%s}", i ? "," : "", s_phone[i].name, home(i) ? "true" : "false", ts);
    }
    if (n < size) snprintf(out + n, size - n, "],\"devices\":%d,\"unknown\":%d}", s_ndev, s_nours < 0 ? -1 : s_unknown);
}
