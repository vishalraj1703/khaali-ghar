// Board B: joins the home WiFi and measures how the signal arrives from Board A (link A).
// Link R is the home router. We ping it 50 times a second. Our router answers in 802.11b format, which
// carries no CSI on the ESP32, but its short control frames (block acks) are OFDM and do. So the receiver
// must let control frames through, and AMPDU must stay enabled in sdkconfig.
#include "home_wifi.h"
#include "freertos/queue.h"
#include "mbedtls/base64.h"
#include "ping/ping_sock.h"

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

static void printer(void *arg)
{
    static sample_t s;
    static unsigned char b[600];
    size_t n;
    for (;;) {
        if (xQueueReceive(s_q, &s, portMAX_DELAY) && !mbedtls_base64_encode(b, sizeof b, &n, (unsigned char *)s.buf, s.len))
            printf("C,%c,%d,%lu,%u,%.*s\n", s.link, s.rssi, (unsigned long)s.ts, s.len, (int)n, b);
    }
}

void app_main(void)
{
    s_q = xQueueCreate(40, sizeof(sample_t));
    home_wifi_start(NULL);
    home_wifi_wait();
    xTaskCreatePinnedToCore(printer, "printer", 4096, NULL, 5, NULL, 1);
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
        printf("S,up=%d,channel=%d,rssi=%d,dropped=%lu\n", up, ap.primary, ap.rssi, (unsigned long)s_dropped);
        vTaskDelay(pdMS_TO_TICKS(5000));
    }
}
