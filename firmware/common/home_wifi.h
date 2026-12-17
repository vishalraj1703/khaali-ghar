// Joins the home WiFi and keeps rejoining. Details come from wifi_secret.h, which is never committed.
#pragma once
#include <string.h>
#include "nvs_flash.h"
#include "esp_log.h"
#include "esp_wifi.h"
#include "esp_netif.h"
#include "esp_event.h"
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"
#include "wifi_secret.h"   // WIFI_SSID, WIFI_PASS

#define WIFI_UP BIT0
static const uint8_t SENDER_MAC[6] = {0x1a, 0, 0, 0, 0, 0x0a};
static EventGroupHandle_t s_wifi;
static esp_netif_t *s_netif;
static volatile int s_fail_reason;

static void on_wifi(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    if (base == WIFI_EVENT && id == WIFI_EVENT_STA_START) {
        esp_wifi_connect();
    } else if (base == WIFI_EVENT && id == WIFI_EVENT_STA_DISCONNECTED) {
        s_fail_reason = ((wifi_event_sta_disconnected_t *)data)->reason;
        xEventGroupClearBits(s_wifi, WIFI_UP);
        esp_wifi_connect();
    } else if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        xEventGroupSetBits(s_wifi, WIFI_UP);
    }
}

static void home_wifi_start(const uint8_t *mac)
{
    esp_err_t r = nvs_flash_init();
    if (r == ESP_ERR_NVS_NO_FREE_PAGES || r == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_ERROR_CHECK(nvs_flash_erase());
        r = nvs_flash_init();
    }
    ESP_ERROR_CHECK(r);
    s_wifi = xEventGroupCreate();
    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());
    s_netif = esp_netif_create_default_wifi_sta();
    wifi_init_config_t c = WIFI_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_wifi_init(&c));
    ESP_ERROR_CHECK(esp_wifi_set_storage(WIFI_STORAGE_RAM));
    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_STA));
    if (mac) ESP_ERROR_CHECK(esp_wifi_set_mac(WIFI_IF_STA, mac));
    ESP_ERROR_CHECK(esp_event_handler_register(WIFI_EVENT, ESP_EVENT_ANY_ID, on_wifi, NULL));
    ESP_ERROR_CHECK(esp_event_handler_register(IP_EVENT, IP_EVENT_STA_GOT_IP, on_wifi, NULL));
    wifi_config_t w = {0};
    strncpy((char *)w.sta.ssid, WIFI_SSID, sizeof(w.sta.ssid));
    strncpy((char *)w.sta.password, WIFI_PASS, sizeof(w.sta.password));
    w.sta.scan_method = WIFI_ALL_CHANNEL_SCAN;
    ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_STA, &w));
    ESP_ERROR_CHECK(esp_wifi_set_bandwidth(WIFI_IF_STA, WIFI_BW_HT20));
#ifdef BEFORE_WIFI_START
    BEFORE_WIFI_START;
#endif
    ESP_ERROR_CHECK(esp_wifi_start());
    ESP_ERROR_CHECK(esp_wifi_set_ps(WIFI_PS_NONE));
}

static void home_wifi_wait(void)
{
    while (!(xEventGroupWaitBits(s_wifi, WIFI_UP, false, true, pdMS_TO_TICKS(4000)) & WIFI_UP)) {
        printf("S,waiting_for_wifi,reason=%d\n", s_fail_reason);
    }
    wifi_ap_record_t ap = {0};
    esp_wifi_sta_get_ap_info(&ap);
    printf("S,wifi_ok,channel=%d,rssi=%d\n", ap.primary, ap.rssi);
}
