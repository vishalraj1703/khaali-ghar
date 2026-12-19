// Experimental: notices WiFi and Bluetooth signals from devices near Board B, including phones that are
// NOT on our WiFi. Phones use random, changing addresses for these signals, so this can say "phone-like
// signals nearby", not which phone or how many. Neighbours' phones are heard too.
//
// Every 5 seconds it prints one line per source heard, then an end line:
//   N,W,<strongest rssi>,<packets>,<address>,<random address 0/1>,<fingerprint>   WiFi "is my network here?" packet
//   N,B,<strongest rssi>,<packets>,<address>,<address kind>,<maker id>            Bluetooth advertisement
//   N,end,<sources>,<sources dropped because the table was full>
#pragma once

// Call once, after esp_wifi_set_promiscuous(true). Starts Bluetooth scanning at about 3% of radio time.
void nearby_start(void);
