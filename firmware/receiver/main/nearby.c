// Experimental nearby-device listener for Board B. See nearby.h for what it prints.
#include <stdio.h>
#include <string.h>
#include "esp_wifi.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "nimble/nimble_port.h"
#include "nimble/nimble_port_freertos.h"
#include "host/ble_hs.h"
#include "nearby.h"

#define MAX_SOURCES 48
#define EVERY_MS 5000

typedef struct {
    char kind;          // 'W' WiFi, 'B' Bluetooth
    uint8_t addr[6];
    int8_t rssi;        // strongest in this window
    uint16_t count;
    uint8_t flag;       // W: 1 if a random address; B: address kind (see addr_kind)
    uint32_t extra;     // W: fingerprint of the packet's capabilities; B: maker id, 0xffff if none
} source_t;

static source_t s_tab[MAX_SOURCES];
static int s_n;
static uint32_t s_full;
static portMUX_TYPE s_lock = portMUX_INITIALIZER_UNLOCKED;

static void note(char kind, const uint8_t *addr, int8_t rssi, uint8_t flag, uint32_t extra)
{
    portENTER_CRITICAL(&s_lock);
    int i = 0;
    while (i < s_n && !(s_tab[i].kind == kind && !memcmp(s_tab[i].addr, addr, 6))) i++;
    if (i == s_n) {
        if (s_n == MAX_SOURCES) { s_full++; portEXIT_CRITICAL(&s_lock); return; }
        s_tab[s_n++] = (source_t){.kind = kind, .rssi = rssi, .flag = flag, .extra = extra};
        memcpy(s_tab[i].addr, addr, 6);
    }
    if (rssi > s_tab[i].rssi) s_tab[i].rssi = rssi;
    if (s_tab[i].count < UINT16_MAX) s_tab[i].count++;
    portEXIT_CRITICAL(&s_lock);
}

// ---- WiFi: probe requests, the packets a phone sends to look for its known networks ----

// The same phone keeps the same capabilities (speeds, features) when its random address changes,
// so a hash of them helps group packets from one phone. The network name (id 0) and channel (id 3) are left out.
static uint32_t fingerprint(const uint8_t *ie, int len)
{
    uint32_t h = 2166136261u;
    while (len >= 2 && ie[1] + 2 <= len) {
        if (ie[0] != 0 && ie[0] != 3)
            for (int k = 0; k < ie[1] + 2; k++) h = (h ^ ie[k]) * 16777619u;
        len -= ie[1] + 2;
        ie += ie[1] + 2;
    }
    return h;
}

static void on_frame(void *buf, wifi_promiscuous_pkt_type_t type)   // runs in the WiFi task: keep it short
{
    if (type != WIFI_PKT_MGMT) return;
    const wifi_promiscuous_pkt_t *p = buf;
    const uint8_t *f = p->payload;
    int len = (int)p->rx_ctrl.sig_len - 4;              // without the 4-byte checksum
    if (len < 24 || f[0] != 0x40) return;               // 0x40 = probe request
    const uint8_t *src = f + 10;
    note('W', src, p->rx_ctrl.rssi, (src[0] & 2) ? 1 : 0, fingerprint(f + 24, len - 24));
}

// ---- Bluetooth: advertisements. Most phones send these often while Bluetooth is on ----

// 0 public, 1 random "resolvable private" (phones use these), 2 random static (often accessories), 3 other random
static uint8_t addr_kind(const ble_addr_t *a)
{
    if (a->type == BLE_ADDR_PUBLIC) return 0;
    uint8_t top = a->val[5] >> 6;                       // val is stored lowest byte first
    return top == 1 ? 1 : top == 3 ? 2 : 3;
}

static uint32_t maker(const uint8_t *d, int len)       // company id from the maker-specific data, if any
{
    while (len >= 2 && d[0] + 1 <= len) {
        if (d[0] >= 3 && d[1] == 0xff) return d[2] | d[3] << 8;
        len -= d[0] + 1;
        d += d[0] + 1;
    }
    return 0xffff;
}

static int on_gap(struct ble_gap_event *e, void *arg)
{
    if (e->type != BLE_GAP_EVENT_DISC) return 0;
    const struct ble_gap_disc_desc *d = &e->disc;
    uint8_t addr[6];
    for (int k = 0; k < 6; k++) addr[k] = d->addr.val[5 - k];   // print in the usual order
    note('B', addr, d->rssi, addr_kind(&d->addr), maker(d->data, d->length_data));
    return 0;
}

static void on_sync(void)
{
    uint8_t own;
    ble_hs_id_infer_auto(0, &own);
    // Listen 30 ms every second (units of 0.625 ms), so WiFi keeps the radio about 97% of the time.
    struct ble_gap_disc_params p = {.itvl = 1600, .window = 48, .passive = 1, .filter_duplicates = 0};
    int rc = ble_gap_disc(own, BLE_HS_FOREVER, &p, on_gap, NULL);
    if (rc) printf("S,nearby_ble_scan_failed,rc=%d\n", rc);
}

static void ble_host(void *arg)
{
    nimble_port_run();
    nimble_port_freertos_deinit();
}

// ---- Printing ----

static void reporter(void *arg)
{
    static source_t copy[MAX_SOURCES];
    for (;;) {
        vTaskDelay(pdMS_TO_TICKS(EVERY_MS));
        portENTER_CRITICAL(&s_lock);
        int n = s_n;
        uint32_t full = s_full;
        memcpy(copy, s_tab, n * sizeof(source_t));
        s_n = 0;
        s_full = 0;
        portEXIT_CRITICAL(&s_lock);
        for (int i = 0; i < n; i++) {
            const source_t *s = &copy[i];
            const uint8_t *a = s->addr;
            printf("N,%c,%d,%u,%02x:%02x:%02x:%02x:%02x:%02x,%u,%08lx\n", s->kind, s->rssi, s->count,
                   a[0], a[1], a[2], a[3], a[4], a[5], s->flag, (unsigned long)s->extra);
        }
        printf("N,end,%d,%lu\n", n, (unsigned long)full);
    }
}

void nearby_start(void)
{
    ESP_ERROR_CHECK(esp_wifi_set_promiscuous_rx_cb(on_frame));
    if (nimble_port_init() != ESP_OK) {
        printf("S,nearby_ble_init_failed\n");
    } else {
        ble_hs_cfg.sync_cb = on_sync;
        nimble_port_freertos_init(ble_host);
    }
    xTaskCreate(reporter, "nearby", 3072, NULL, 2, NULL);
}
