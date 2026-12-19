// Board B: joins the home WiFi, measures how the signal arrives from Board A (link A) and the router (link R),
// decides by itself whether something moves (detect.c), beeps the buzzer, reads the distance sensor,
// and prints one status line ("J,{...}") a second.
// Link R is the home router. We ping it 50 times a second. Our router answers in 802.11b format, which
// carries no CSI on the ESP32, but its short control frames (block acks) are OFDM and do. So the receiver
// must let control frames through, and AMPDU must stay enabled in sdkconfig.
#include "home_wifi.h"
#include "freertos/queue.h"
#include "mbedtls/base64.h"
#include "ping/ping_sock.h"
#include "driver/gpio.h"
#include "driver/uart.h"
#include "driver/uart_vfs.h"
#include "esp_rom_sys.h"
#include "esp_timer.h"
#include "detect.h"
#include "guard.h"
#include "presence.h"
#include "cloud.h"
#include "esp_random.h"
#include "esp_netif_sntp.h"
#include "nvs.h"
#include <time.h>

#define BUZZER 23
#define TRIG 18
#define ECHO 19
static volatile bool s_raw;            // print raw CSI lines (for the laptop test tools)
static volatile bool s_show_cm;        // print every distance reading (for the laptop test tools)
static volatile int s_step_ms;         // how long one decision takes
static volatile int s_distance = -1;   // nearest ultrasonic distance in the last second, in cm, -1 if no echo
static volatile int s_door = -1;       // doorway: -1 learning, 0 clear, 1 crossed in the last second
static volatile bool s_door_learn = true;
static guard_t s_guard;                // only the decide task touches it; others send one-letter commands
typedef struct { char c; int n; } cmd_t;
static QueueHandle_t s_cmd;
static volatile int s_family = -2;     // test commands o and p: 1 home, 0 all left; -2 = use the real phones (presence.c)
static volatile bool s_siren;
static TaskHandle_t s_buzzer;

typedef struct { char link; int8_t rssi; uint16_t len; uint32_t ts; int8_t buf[384]; } sample_t;
static QueueHandle_t s_q;
static uint8_t s_router[6];
static volatile uint32_t s_dropped;

static void on_csi(void *ctx, wifi_csi_info_t *i)   // runs in the WiFi task, so only copy here
{
    if (!i || !i->buf || i->len > 384) return;
    char link = !memcmp(i->mac, SENDER_MAC, 6) ? 'A' : !memcmp(i->mac, s_router, 6) ? 'R' : 0;
    if (!link) return;
    static sample_t s;
    s.link = link; s.rssi = i->rx_ctrl.rssi; s.len = i->len; s.ts = i->rx_ctrl.timestamp;
    memcpy(s.buf, i->buf, i->len);
    if (xQueueSend(s_q, &s, 0) != pdTRUE) s_dropped++;
}

// Phones that look for WiFi send "probe requests", even if they never join ours. We only count them and note the
// strongest one; no address is kept or sent. A phone in use close by searches often and strongly: at least 4 of the last
// 12 five-second windows had one at -55 dBm or more (docs/phone-nearby-test.md). Only a clue: it never starts an alarm.
static volatile int s_probes, s_probe_best = -127;
static volatile bool s_phone_near;
static void phone_windows(int best) { static unsigned seen; seen = (seen << 1 | (best >= -55)) & 0xfff; s_phone_near = __builtin_popcount(seen) >= 4; }
static void on_packet(void *buf, wifi_promiscuous_pkt_type_t type)
{
    const wifi_promiscuous_pkt_t *p = buf;
    if (type != WIFI_PKT_MGMT || p->payload[0] != 0x40) return;
    s_probes++; if (p->rx_ctrl.rssi > s_probe_best) s_probe_best = p->rx_ctrl.rssi;
}

static void printer(void *arg)   // feeds every packet to the detector, and prints it if raw output is on
{
    static sample_t s;
    static unsigned char b[600];
    static uint32_t last; static int64_t high;
    size_t n;
    for (;;) {
        if (!xQueueReceive(s_q, &s, portMAX_DELAY)) continue;
        if (s.ts < last && last - s.ts > 1U << 31) high += 1LL << 32;      // the radio clock wraps every 71 minutes
        last = s.ts;
        det_push(s.link == 'A' ? 0 : 1, high + s.ts, s.buf, s.len);
        if (s_raw && !mbedtls_base64_encode(b, sizeof b, &n, (unsigned char *)s.buf, s.len))
            printf("C,%c,%d,%lu,%u,%.*s\n", s.link, s.rssi, (unsigned long)s.ts, s.len, (int)n, b);
    }
}

static void buzzer(void *arg)   // silent in normal use, so it never warns anyone; long beeps while the alarm is on
{
    uint32_t n;
    for (;;) {
        if (xTaskNotifyWait(0, UINT32_MAX, &n, pdMS_TO_TICKS(100)))
            while (n--) { gpio_set_level(BUZZER, 1); vTaskDelay(pdMS_TO_TICKS(150)); gpio_set_level(BUZZER, 0); vTaskDelay(pdMS_TO_TICKS(150)); }
        while (s_siren) { gpio_set_level(BUZZER, 1); vTaskDelay(pdMS_TO_TICKS(600)); gpio_set_level(BUZZER, 0); vTaskDelay(pdMS_TO_TICKS(150)); }
    }
}

// HC-SR04. The echo edges are timed in an interrupt, so the detector and WiFi cannot disturb the reading.
static volatile int64_t s_rise, s_fall;
static void IRAM_ATTR echo_edge(void *arg)
{
    if (gpio_get_level(ECHO)) s_rise = esp_timer_get_time(); else s_fall = esp_timer_get_time();
}
static int distance_cm(void)    // -1 if no echo, or farther than 4 m
{
    if (gpio_get_level(ECHO)) return -1;        // still waiting for the last echo
    s_rise = s_fall = 0;
    gpio_set_level(TRIG, 1); esp_rom_delay_us(12); gpio_set_level(TRIG, 0);
    vTaskDelay(pdMS_TO_TICKS(40));
    int64_t up = s_rise, down = s_fall;
    if (!up || down <= up) return -1;
    int cm = (down - up) / 58;
    return cm < 2 || cm > 400 ? -1 : cm;
}
// 10 readings a second. Clothes often swallow the sound, so the distance to a person is not reliable. What is
// reliable is that the steady empty reading changes: the doorway counts as crossed when 3 of the last 5
// readings are more than 6 cm outside the learned range, or have no echo. A range, because two surfaces behind the
// doorway can answer in turn (115 and 123 cm in our room).
// If somebody stood there while it learned, the empty doorway would look crossed for ever. So when nearly all readings
// of 30 seconds are outside the range but steady, those become the new empty doorway. A walking person is not steady.
static int s_hist[401], s_block[401], s_lo, s_hi; static int s_silent; static bool s_echo = true;
static void door_range(int total)              // from s_hist: 5% to 95% of the readings, near the middle one
{
    int real = total - s_hist[0], sum = 0, med = 0; s_lo = s_hi = 0;
    for (int i = 1; i <= 400; i++) {
        sum += s_hist[i];
        if (!s_lo && sum > real / 20) s_lo = i;
        if (!med && sum > real / 2) med = i;
        if (!s_hi && sum > real * 19 / 20) s_hi = i;
    }
    s_silent = s_hist[0] * 100 / total;        // % without an echo
    s_echo = real >= total * 3 / 10;           // false: nothing within 4 m, so any echo is somebody
    if (s_lo < med - 15) s_lo = med - 15;
    if (s_hi > med + 15) s_hi = med + 15;
}
static bool door_steady(int total)             // from s_block: 9 of 10 readings within 6 cm of one distance, or all silent
{
    for (int i = 1, near = 0; i <= 400; i++) {
        near += s_block[i]; if (i > 13) near -= s_block[i - 13];
        if (near * 10 >= total * 9) return true;
    }
    return s_block[0] * 10 >= total * 9;
}
static void ultrasonic(void *arg)
{
    int nl = 0, bits = 0, hold = 0, nb = 0, nodd = 0;
    int h[3] = {999, 999, 999}, sec[10], n = 0;
    for (int i = 0; i < 10; i++) sec[i] = 999;
    TickType_t next = xTaskGetTickCount();
    for (;;) {
        int raw = distance_cm();
        h[n % 3] = raw < 0 ? 999 : raw;
        int a = h[0], b = h[1], c = h[2];
        int mid = a > b ? (b > c ? b : (a > c ? c : a)) : (a > c ? a : (b > c ? c : b));
        sec[n++ % 10] = mid;
        int near = 999; for (int i = 0; i < 10; i++) if (sec[i] < near) near = sec[i];
        s_distance = near == 999 ? -1 : near;
        if (s_door_learn) { s_door_learn = false; nl = nb = nodd = 0; s_door = -1; memset(s_hist, 0, sizeof s_hist); memset(s_block, 0, sizeof s_block); }
        int v = raw < 0 ? 0 : raw;             // 0 = no echo
        if (nl < 100) {                        // 10 s: the range of the empty doorway
            s_hist[v]++;
            if (++nl == 100) { door_range(100); bits = hold = 0; s_door = 0; }
        } else {
            bool odd = !v ? s_echo && s_silent < 10 : !s_echo || v < s_lo - 6 || v > s_hi + 6;
            bits = (bits << 1 | odd) & 31;
            if (__builtin_popcount(bits) >= 3) hold = 10; else if (hold) hold--;
            s_door = hold > 0;
            s_block[v]++; nodd += odd;
            if (++nb == 300) {
                if (nodd >= 270 && door_steady(300)) {
                    memcpy(s_hist, s_block, sizeof s_hist); door_range(300); bits = hold = 0; s_door = 0;
                    printf("S,doorway corrected to %d-%d cm\n", s_lo, s_hi);
                }
                nb = nodd = 0; memset(s_block, 0, sizeof s_block);
            }
        }
        if (s_show_cm) printf("U,%d,%d,%d\n", raw, mid == 999 ? -1 : mid, s_door);
        vTaskDelayUntil(&next, pdMS_TO_TICKS(100));
    }
}

static void send_cmd(char c, int n) { cmd_t k = {c, n}; xQueueSend(s_cmd, &k, 0); }   // from the laptop or AWS

// One-letter commands from the laptop; AWS uses the same ones (cloud.c).
// Guard: x automatic, a away, h home, n night, l learn now, L learn in a minute | answer: y yes, j no, e expecting someone (1 hour), s simulate movement
// Phones (for tests): o pretend home, p pretend all left, w use the real phones | tools: r/q raw on/off, u/v distances on/off, b beep
static void commands(void *arg)
{
    uint8_t c;
    for (;;) {
        if (uart_read_bytes(UART_NUM_0, &c, 1, portMAX_DELAY) != 1) continue;
        if (c == 'r') s_raw = true;
        else if (c == 'q') s_raw = false;
        else if (c == 'u') s_show_cm = true;
        else if (c == 'v') s_show_cm = false;
        else if (c == 'b') xTaskNotify(s_buzzer, 3, eSetValueWithOverwrite);
        else send_cmd(c, 60);
    }
}

static void save_mode(guard_mode_t m)       // remembered through a power cut
{
    nvs_handle_t h;
    if (nvs_open("guard", NVS_READWRITE, &h) == ESP_OK) { nvs_set_u8(h, "mode", m); nvs_commit(h); nvs_close(h); }
}
static guard_mode_t load_mode(void)
{
    nvs_handle_t h; uint8_t m = MODE_AUTO;
    if (nvs_open("guard", NVS_READONLY, &h) == ESP_OK) { nvs_get_u8(h, "mode", &m); nvs_close(h); }
    return m > MODE_NIGHT ? MODE_AUTO : m;
}

static void iso_time(char *out, size_t n)   // "2026-12-18T21:42:05+05:30", or empty if the clock is not set yet
{
    time_t t = time(NULL); struct tm l; localtime_r(&t, &l);
    if (l.tm_year < 126) { out[0] = 0; return; }
    strftime(out, n, "%Y-%m-%dT%H:%M:%S+05:30", &l);
}
static void on_event(const char *kind, const char *text)
{
    static uint32_t boot; static int n; static char alert[24];
    char ts[32], id[24], msg[400], more[96] = ""; iso_time(ts, sizeof ts);
    if (!boot) boot = esp_random() | 1;
    snprintf(id, sizeof id, "b%08lx-%d", (unsigned long)boot, ++n);
    bool asks = !strcmp(kind, "alert_sent");
    if (asks) {
        strcpy(alert, id);
        snprintf(more, sizeof more, ",\"wait\":%d,\"why\":\"%s\",\"family\":\"%s\"", (int)((s_guard.deadline - (uint32_t)(esp_timer_get_time() / 1000) + 500) / 1000),
                 s_guard.family_check ? "check" : s_guard.by_door ? "door" : "movement",
                 s_guard.fam == 1 ? "home" : s_guard.fam == 0 ? "none" : "not known");
    }
    bool about = asks || !strncmp(kind, "answered", 8) || !strcmp(kind, "no_answer") || !strcmp(kind, "alarm");
    snprintf(msg, sizeof msg, "{\"deviceId\":\"home-1\",\"id\":\"%s\",\"ts\":\"%s\",\"kind\":\"%s\",\"text\":\"%s\"%s%s%s%s}",
             id, ts, kind, text, about ? ",\"alertId\":\"" : "", about ? alert : "", about ? "\"" : "", more);
    printf("E,%s\n", msg);
    cloud_event(msg);
}

static void decide(void *arg)   // every 0.5 s: decide; every 1 s: print one status line for AWS and the app
{
    static const char *MODES[] = {"auto", "away", "home", "night"}, *ALERTS[] = {"none", "asking", "alarm"};
    det_status_t d; guard_in_t in; bool moving = false; int calm = 0, tick = 0; cmd_t k; uint32_t sim = 0, door_seen = 0;
    TickType_t next = xTaskGetTickCount();
    guard_init(&s_guard, load_mode(), on_event);
    for (;;) {
        vTaskDelayUntil(&next, pdMS_TO_TICKS(500));
        int64_t t0 = esp_timer_get_time(); uint32_t ms = t0 / 1000;
        while (xQueueReceive(s_cmd, &k, 0)) {
            char c = k.c;
            guard_mode_t m = c == 'x' ? MODE_AUTO : c == 'a' ? MODE_AWAY : c == 'h' ? MODE_HOME : MODE_NIGHT;
            if (strchr("xahn", c)) { guard_set(&s_guard, m, ms); save_mode(m); }
            else if (c == 'l') { s_guard.learn_at = 0; s_guard.learn = true; }
            else if (c == 'y' || c == 'j') guard_answer(&s_guard, c == 'y', ms);
            else if (c == 'e') guard_pause(&s_guard, k.n, ms);
            else if (c == 'L') s_guard.learn_at = (ms + LEAVE_MS) | 1;   // from the app: a minute to leave the room first
            else if (c == 's') { sim = (ms + 8000) | 1; on_event("simulated", "Test movement started by the family"); }
            else if (c == 'o' || c == 'p') s_family = c == 'o';
            else if (c == 'w') s_family = -2;
            else if (c == 'k') presence_learn_devices();
        }
        if (s_guard.learn) { s_guard.learn = false; det_relearn(); s_door_learn = true; printf("S,learning\n"); }
        bool came = s_guard.last_door && ms - s_guard.last_door < 10000;   // the doorway was crossed just now
        det_step(t0, came ? LIMIT_DOOR_X : LIMIT_X, &d);
        s_step_ms = (esp_timer_get_time() - t0) / 1000;
        if (d.learning_left) moving = false;
        else if (!moving && d.run >= 6) { moving = true; calm = 0; }
        else if (moving) { calm = d.run ? 0 : calm + 1; if (calm >= 10) moving = false; }

        time_t now = time(NULL); struct tm l; localtime_r(&now, &l);
        in = (guard_in_t){.ms = ms, .minute = l.tm_year < 126 ? -1 : l.tm_hour * 60 + l.tm_min, .family_home = s_family == -2 ? presence_family_home() : s_family,
                          .ready = !d.learning_left, .person = d.run > 0, .moving = moving, .door = s_door == 1};
        bool pretend = sim && (int32_t)(sim - ms) > 0;       // "Simulate movement": the same path as real movement
        if (pretend) in.person = in.moving = true;
        guard_step(&s_guard, &in);
        s_siren = s_guard.alert == ALERT_ALARM;
        if (presence_new_device()) on_event("new_device", "A device we don't know joined the home WiFi");

        // The guard is on, someone moved in the last minute, and a phone is in use close by: note it once in 10 minutes
        static uint32_t moved, noted;
        if (moving) moved = ms | 1;
        if (s_phone_near && s_guard.mode == MODE_AWAY && moved && ms - moved < 60000 && (!noted || ms - noted > 600000)) {
            noted = ms | 1; on_event("phone_near", "A phone in use was heard close to the board");
        }

        const char *like = moving || pretend || d.run ? "person" : d.fan >= 6 ? "fan" : "none";   // what the WiFi signal looks like
        const char *state = moving || pretend ? "movement" : d.run ? "checking" : "quiet";
        if (s_door == 1) door_seen = ms | 1;
        if (++tick % 2) continue;
        bool learning = d.learning_left || s_guard.learn_at;
        char links[160] = "", one[80], ts[32];
        int fam_home = in.family_home;
        const char *names[2] = {"A", "R"};
        for (int i = 0; i < DET_LINKS; i++) {
            if (!d.link[i].ok) continue;
            snprintf(one, sizeof one, "%s\"%s\":{\"ok\":true,\"level\":%.2f}", links[0] ? "," : "", names[i], d.link[i].learned ? d.link[i].slow_x : 0);
            strlcat(links, one, sizeof links);
        }
        char dist[12]; int cm = s_distance;
        if (cm < 0) strcpy(dist, "null"); else snprintf(dist, sizeof dist, "%d", cm);
        iso_time(ts, sizeof ts);
        static char live[600];
        snprintf(live, sizeof live, "{\"deviceId\":\"home-1\",\"ts\":\"%s\",\"up\":%lu,\"online\":true,\"armed\":%s,\"mode\":\"%s\",\"setMode\":\"%s\",\"state\":\"%s\",\"like\":\"%s\",\"phone\":%s,\"level\":%.2f,"
               "\"learning\":%s,\"links\":{%s},\"distanceCm\":%s,\"doorway\":%s,\"alert\":\"%s\",\"familyHome\":%s}",
               ts, (unsigned long)(ms / 1000), s_guard.mode == MODE_HOME ? "false" : "true", MODES[s_guard.mode], MODES[s_guard.set], state, like, s_phone_near ? "true" : "false", d.level,
               learning ? "true" : "false", links, dist, s_door < 0 ? "null" : door_seen && (int32_t)(ms - door_seen) < 3000 ? "\"crossed\"" : "\"clear\"", ALERTS[s_guard.alert],
               fam_home < 0 ? "null" : fam_home ? "true" : "false");
        printf("J,%s\n", live);
        cloud_live(live);
        if (tick % 20 == 0) { static char fam[400]; presence_json(fam, sizeof fam); printf("P,%s\n", fam); if (tick % 60 == 0) cloud_family(fam); }
    }
}

void app_main(void)
{
    s_q = xQueueCreate(60, sizeof(sample_t));
    home_wifi_start(NULL);
    home_wifi_wait();
    ESP_ERROR_CHECK(uart_driver_install(UART_NUM_0, 512, 0, 0, NULL, 0));
    uart_vfs_dev_use_driver(UART_NUM_0);
    gpio_set_level(BUZZER, 0);
    gpio_config_t out = {.pin_bit_mask = 1ULL << BUZZER | 1ULL << TRIG, .mode = GPIO_MODE_OUTPUT};
    gpio_config_t in = {.pin_bit_mask = 1ULL << ECHO, .mode = GPIO_MODE_INPUT, .pull_down_en = 1, .intr_type = GPIO_INTR_ANYEDGE};
    ESP_ERROR_CHECK(gpio_config(&out)); ESP_ERROR_CHECK(gpio_config(&in));
    gpio_set_level(BUZZER, 0); gpio_set_level(TRIG, 0);
    ESP_ERROR_CHECK(gpio_install_isr_service(0)); ESP_ERROR_CHECK(gpio_isr_handler_add(ECHO, echo_edge, NULL));
    setenv("TZ", "IST-5:30", 1); tzset();
    esp_sntp_config_t clock = ESP_NETIF_SNTP_DEFAULT_CONFIG("pool.ntp.org");
    ESP_ERROR_CHECK(esp_netif_sntp_init(&clock));
    s_cmd = xQueueCreate(8, sizeof(cmd_t));
    det_init();
    xTaskCreatePinnedToCore(printer, "printer", 4096, NULL, 5, NULL, 1);
    xTaskCreate(buzzer, "buzzer", 2048, NULL, 4, &s_buzzer);
    xTaskCreate(ultrasonic, "ultrasonic", 3072, NULL, 3, NULL);
    xTaskCreate(commands, "commands", 2048, NULL, 3, NULL);
    xTaskCreatePinnedToCore(decide, "decide", 6144, NULL, 4, NULL, 1);
    wifi_csi_config_t c = {.lltf_en = true, .htltf_en = true, .stbc_htltf2_en = true, .ltf_merge_en = true, .channel_filter_en = true};
    wifi_promiscuous_filter_t all = {.filter_mask = WIFI_PROMIS_FILTER_MASK_ALL}, ctrl = {.filter_mask = WIFI_PROMIS_CTRL_FILTER_MASK_ALL};
    ESP_ERROR_CHECK(esp_wifi_set_promiscuous_filter(&all));
    ESP_ERROR_CHECK(esp_wifi_set_promiscuous_ctrl_filter(&ctrl));
    ESP_ERROR_CHECK(esp_wifi_set_promiscuous_rx_cb(on_packet));
    ESP_ERROR_CHECK(esp_wifi_set_promiscuous(true));   // needed to hear Board A's broadcasts in every case
    ESP_ERROR_CHECK(esp_wifi_set_csi_config(&c));
    ESP_ERROR_CHECK(esp_wifi_set_csi_rx_cb(on_csi, NULL));
    ESP_ERROR_CHECK(esp_wifi_set_csi(true));

    presence_start(s_netif);
    esp_netif_ip_info_t ip;
    ESP_ERROR_CHECK(esp_netif_get_ip_info(s_netif, &ip));
    esp_ping_config_t p = ESP_PING_DEFAULT_CONFIG();
    p.count = ESP_PING_COUNT_INFINITE; p.interval_ms = 20; p.timeout_ms = 200; p.data_size = 8;
    p.target_addr.type = ESP_IPADDR_TYPE_V4; p.target_addr.u_addr.ip4.addr = ip.gw.addr;
    esp_ping_callbacks_t cb = {0};
    esp_ping_handle_t h;
    ESP_ERROR_CHECK(esp_ping_new_session(&p, &cb, &h));
    ESP_ERROR_CHECK(esp_ping_start(h));
    cloud_start(send_cmd);
    for (;;) {
        wifi_ap_record_t ap = {0};
        int up = esp_wifi_sta_get_ap_info(&ap) == ESP_OK;
        if (up) memcpy(s_router, ap.bssid, 6);
        printf("S,up=%d,channel=%d,rssi=%d,dropped=%lu,step_ms=%d,free=%lu,aws=%d,probes=%d,probe_rssi=%d\n", up, ap.primary, ap.rssi, (unsigned long)s_dropped, s_step_ms, (unsigned long)esp_get_free_heap_size(), cloud_connected(), s_probes, s_probe_best); phone_windows(s_probe_best); s_probes = 0; s_probe_best = -127;
        vTaskDelay(pdMS_TO_TICKS(5000));
    }
}
