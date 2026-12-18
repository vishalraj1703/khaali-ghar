// Which family phones are at home, from the devices on the home WiFi. The same rules as presence/tracker.py:
// a phone is home while it was seen in the last 15 minutes, because a locked phone does not answer every time.
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include "esp_netif.h"

void presence_start(esp_netif_t *netif);      // call once, after the home WiFi is connected
int presence_family_home(void);               // 1 a family phone is home, 0 all have left, -1 not known yet or no phones listed
void presence_json(char *out, int size);      // {"anyFamilyHome":true,"people":[{"name":..,"home":..,"lastSeen":..}]}
