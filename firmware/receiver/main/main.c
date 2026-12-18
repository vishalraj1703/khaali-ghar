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

#define BUZZER 23
#define TRIG 18
#define ECHO 19
static volatile bool s_raw;
static volatile int s_step_ms;          // how long one decision takes            // print raw CSI lines (for the laptop test tools)
static volatile int s_distance = -1;   // ultrasonic distance in cm, -1 if nothing in front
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

static void printer(void *arg)   // feeds every packet to the detector, and prints it if raw output is on
{
    static sample_t s;
    static unsigned char b[600];
    static uint32_t last; static int64_t high;
    size_t n;
    for (;;) {
        if (!xQueueReceive(s_q, &s, portMAX_DELAY)) continue;
        if (s.ts < last) high += 1LL << 32;      // the radio clock wraps every 71 minutes
        last = s.ts;
        det_push(s.link == 'A' ? 0 : 1, high + s.ts, s.buf, s.len);
        if (s_raw && !mbedtls_base64_encode(b, sizeof b, &n, (unsigned char *)s.buf, s.len))
            printf("C,%c,%d,%lu,%u,%.*s\n", s.link, s.rssi, (unsigned long)s.ts, s.len, (int)n, b);
    }
}

static void buzzer(void *arg)   // beeps n times when notified with n
{
    uint32_t n;
    for (;;) {
        xTaskNotifyWait(0, UINT32_MAX, &n, portMAX_DELAY);
        for (uint32_t k = 0; k < n; k++) {
            gpio_set_level(BUZZER, 1); vTaskDelay(pdMS_TO_TICKS(150));
            gpio_set_level(BUZZER, 0); vTaskDelay(pdMS_TO_TICKS(150));
        }
    }
}
static void beep(int n) { xTaskNotify(s_buzzer, n, eSetValueWithOverwrite); }

static int distance_cm(void)    // HC-SR04: -1 if no echo or farther than 4 m
{
    if (gpio_get_level(ECHO)) return -1;
    gpio_set_level(TRIG, 1); esp_rom_delay_us(12); gpio_set_level(TRIG, 0);
    int64_t t = esp_timer_get_time();
    while (!gpio_get_level(ECHO)) if (esp_timer_get_time() - t > 5000) return -1;
    t = esp_timer_get_time();
    while (gpio_get_level(ECHO)) if (esp_timer_get_time() - t > 25000) return -1;
    int cm = (esp_timer_get_time() - t) / 58;
    return cm > 400 ? -1 : cm;
}
static void ultrasonic(void *arg)
{
    for (;;) { s_distance = distance_cm(); vTaskDelay(pdMS_TO_TICKS(250)); }
}

static void commands(void *arg)  // one-letter commands from the laptop: r raw on, q raw off, l learn the room again, b beep
{
    uint8_t c;
    for (;;) {
        if (uart_read_bytes(UART_NUM_0, &c, 1, portMAX_DELAY) != 1) continue;
        if (c == 'r') s_raw = true;
        else if (c == 'q') s_raw = false;
        else if (c == 'l') { det_relearn(); beep(1); printf("S,relearn\n"); }
        else if (c == 'b') beep(3);
    }
}

static void decide(void *arg)   // every 0.5 s: decide; every 1 s: print one status line for AWS and the app
{
    det_status_t d; bool moving = false, was_learning = true; int calm = 0, tick = 0;
    TickType_t next = xTaskGetTickCount();
    beep(1);                     // start learning the empty room
    for (;;) {
        vTaskDelayUntil(&next, pdMS_TO_TICKS(500));
        int64_t t0 = esp_timer_get_time();
        det_step(t0, &d);
        s_step_ms = (esp_timer_get_time() - t0) / 1000;
        if (was_learning && !d.learning_left && (d.link[0].learned || d.link[1].learned)) { was_learning = false; beep(2); }
        if (d.learning_left) was_learning = true;
        if (!moving && d.run >= 6) { moving = true; calm = 0; beep(3); }
        if (moving) { calm = d.run ? 0 : calm + 1; if (calm >= 10) moving = false; }
        const char *state = moving ? "movement" : d.run ? "checking" : "quiet";
        if (++tick % 2) continue;
        char links[160] = "", one[80];
        const char *names[2] = {"A", "R"};
        for (int i = 0; i < DET_LINKS; i++) {
            if (!d.link[i].ok) continue;
            snprintf(one, sizeof one, "%s\"%s\":{\"ok\":true,\"level\":%.2f}", links[0] ? "," : "", names[i], d.link[i].learned ? d.link[i].slow_x : 0);
            strlcat(links, one, sizeof links);
        }
        char dist[12]; int cm = s_distance;
        if (cm < 0) strcpy(dist, "null"); else snprintf(dist, sizeof dist, "%d", cm);
        printf("J,{\"deviceId\":\"home-1\",\"up\":%lld,\"online\":true,\"armed\":true,\"state\":\"%s\",\"level\":%.2f,"
               "\"learning\":%s,\"links\":{%s},\"distanceCm\":%s}\n",
               esp_timer_get_time() / 1000000, state, d.level, d.learning_left ? "true" : "false", links, dist);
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
    gpio_config_t in = {.pin_bit_mask = 1ULL << ECHO, .mode = GPIO_MODE_INPUT, .pull_down_en = 1};
    ESP_ERROR_CHECK(gpio_config(&out)); ESP_ERROR_CHECK(gpio_config(&in));
    gpio_set_level(BUZZER, 0); gpio_set_level(TRIG, 0);
    det_init();
    xTaskCreatePinnedToCore(printer, "printer", 4096, NULL, 5, NULL, 1);
    xTaskCreate(buzzer, "buzzer", 2048, NULL, 4, &s_buzzer);
    xTaskCreate(ultrasonic, "ultrasonic", 2048, NULL, 3, NULL);
    xTaskCreate(commands, "commands", 2048, NULL, 3, NULL);
    xTaskCreatePinnedToCore(decide, "decide", 6144, NULL, 4, NULL, 1);
    wifi_csi_config_t c = {.lltf_en = true, .htltf_en = true, .stbc_htltf2_en = true, .ltf_merge_en = true, .channel_filter_en = true};
    wifi_promiscuous_filter_t all = {.filter_mask = WIFI_PROMIS_FILTER_MASK_ALL}, ctrl = {.filter_mask = WIFI_PROMIS_CTRL_FILTER_MASK_ALL};
    ESP_ERROR_CHECK(esp_wifi_set_promiscuous_filter(&all));
    ESP_ERROR_CHECK(esp_wifi_set_promiscuous_ctrl_filter(&ctrl));
    ESP_ERROR_CHECK(esp_wifi_set_promiscuous(true));   // needed to hear Board A's broadcasts in every case
    ESP_ERROR_CHECK(esp_wifi_set_csi_config(&c));
    ESP_ERROR_CHECK(esp_wifi_set_csi_rx_cb(on_csi, NULL));
    ESP_ERROR_CHECK(esp_wifi_set_csi(true));

    esp_netif_ip_info_t ip;
    ESP_ERROR_CHECK(esp_netif_get_ip_info(s_netif, &ip));
    esp_ping_config_t p = ESP_PING_DEFAULT_CONFIG();
    p.count = ESP_PING_COUNT_INFINITE; p.interval_ms = 20; p.timeout_ms = 200; p.data_size = 8;
    p.target_addr.type = ESP_IPADDR_TYPE_V4; p.target_addr.u_addr.ip4.addr = ip.gw.addr;
    esp_ping_callbacks_t cb = {0};
    esp_ping_handle_t h;
    ESP_ERROR_CHECK(esp_ping_new_session(&p, &cb, &h));
    ESP_ERROR_CHECK(esp_ping_start(h));
    for (;;) {
        wifi_ap_record_t ap = {0};
        int up = esp_wifi_sta_get_ap_info(&ap) == ESP_OK;
        if (up) memcpy(s_router, ap.bssid, 6);
        printf("S,up=%d,channel=%d,rssi=%d,dropped=%lu,step_ms=%d,free=%lu\n", up, ap.primary, ap.rssi, (unsigned long)s_dropped, s_step_ms, (unsigned long)esp_get_free_heap_size());
        vTaskDelay(pdMS_TO_TICKS(5000));
    }
}
