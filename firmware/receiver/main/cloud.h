// Board B's line to AWS IoT Core: status and events go out, YES / NO and mode changes come in.
// Without the private certificate files (made by cloud/deploy.ps1) the board simply works on its own.
#pragma once
#include <stdbool.h>

// cmd: 'y' yes, 'j' no, 'x' 'a' 'h' 'n' modes, 'e' pause for `minutes`, 's' simulate movement, 'k' everything on the WiFi now is ours
typedef void (*cloud_cmd_fn)(char cmd, int minutes);
void cloud_start(cloud_cmd_fn on_cmd);
void cloud_live(const char *json);      // dropped if not connected: an old status is useless
void cloud_family(const char *json);
void cloud_event(const char *json);     // kept and sent later if the internet is down
bool cloud_connected(void);
