// Board A: joins the home WiFi to share its channel, then broadcasts 100 small packets a second.
#include "home_wifi.h"
#include "esp_now.h"

void app_main(void)
{
    home_wifi_start(SENDER_MAC);
    home_wifi_wait();
    ESP_ERROR_CHECK(esp_now_init());
    esp_now_peer_info_t p = {.channel = 0, .ifidx = WIFI_IF_STA, .peer_addr = {0xff, 0xff, 0xff, 0xff, 0xff, 0xff}};
    ESP_ERROR_CHECK(esp_now_add_peer(&p));
    esp_now_rate_config_t rate = {.phymode = WIFI_PHY_MODE_HT20, .rate = WIFI_PHY_RATE_MCS0_LGI};
    ESP_ERROR_CHECK(esp_now_set_peer_rate_config(p.peer_addr, &rate));
    TickType_t next = xTaskGetTickCount();
    uint32_t fails = 0;
    for (uint32_t n = 1;; n++) {
        if (esp_now_send(p.peer_addr, (uint8_t *)&n, sizeof n) != ESP_OK) fails++;
        if (n % 500 == 0) printf("S,sent=%lu,fails=%lu,wifi=%d\n", (unsigned long)n, (unsigned long)fails, (int)(xEventGroupGetBits(s_wifi) & WIFI_UP));
        vTaskDelayUntil(&next, pdMS_TO_TICKS(10));
    }
}
