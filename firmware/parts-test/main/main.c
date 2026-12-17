// Checks the buzzer (D23) and the HC-SR04 distance sensor (Trig D18, Echo D19 through a resistor divider).
#include <stdio.h>
#include "driver/gpio.h"
#include "esp_rom_sys.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#define BUZZER 23
#define TRIG 18
#define ECHO 19

static float distance_cm(void)   // -1: echo never started, -2: echo stuck high, -3: too far
{
    if (gpio_get_level(ECHO)) return -2;
    gpio_set_level(TRIG, 1); esp_rom_delay_us(12); gpio_set_level(TRIG, 0);
    int64_t t = esp_timer_get_time();
    while (!gpio_get_level(ECHO)) if (esp_timer_get_time() - t > 5000) return -1;
    t = esp_timer_get_time();
    while (gpio_get_level(ECHO)) if (esp_timer_get_time() - t > 30000) return -3;
    return (esp_timer_get_time() - t) / 58.0f;
}

void app_main(void)
{
    gpio_set_level(BUZZER, 0);
    gpio_config_t out = {.pin_bit_mask = 1ULL << BUZZER | 1ULL << TRIG, .mode = GPIO_MODE_OUTPUT};
    gpio_config_t in = {.pin_bit_mask = 1ULL << ECHO, .mode = GPIO_MODE_INPUT, .pull_down_en = 1};
    gpio_config(&out); gpio_config(&in);
    gpio_set_level(BUZZER, 0); gpio_set_level(TRIG, 0);
    printf("T,start\n");
    vTaskDelay(pdMS_TO_TICKS(3000));
    for (int i = 1; i <= 3; i++) {
        printf("T,beep %d\n", i);
        gpio_set_level(BUZZER, 1); vTaskDelay(pdMS_TO_TICKS(300));
        gpio_set_level(BUZZER, 0); vTaskDelay(pdMS_TO_TICKS(500));
    }
    for (;;) { printf("T,cm=%.1f\n", distance_cm()); vTaskDelay(pdMS_TO_TICKS(250)); }
}
