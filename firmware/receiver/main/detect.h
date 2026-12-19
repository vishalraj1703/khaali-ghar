// Movement detection that runs on Board B. The rule of sensing/detect2.py (17 Dec 2026) with a higher limit:
// learn the empty room, then look for slow changes (0.3-3 Hz) at least 3x the empty room that also
// stand out from fast changes (8-20 Hz) by 1.2x, for 6 decisions in a row (3 s).
// The limit was 2x. In 30 minutes of empty room (18 Dec) that gave 7 false movements; the flicker never held
// above 2.3x for 3 s. 2x is still used just after the doorway sensor saw someone.
#pragma once
#include <stdint.h>
#include <stdbool.h>

#define DET_LINKS 2          // 0 = Board A, 1 = router (or phone hotspot)
typedef struct {
    bool ok;                 // packets arrived in the last 2 s
    bool learned;
    float slow_x, fast_x;    // compared with the empty room
    bool person_like;
} det_link_t;
typedef struct {
    det_link_t link[DET_LINKS];
    int learning_left;       // decisions still needed to learn the room, 0 when done
    int fan;                 // decisions in a row that look like a fan: fast and steady, and not like a person
    int run;                 // person-like decisions in a row (best link)
    float level;             // highest slow_x of the links
} det_status_t;

void det_init(void);
void det_push(int link, int64_t t_us, const int8_t *buf, int len);   // one CSI packet
#define LIMIT_X 3.0f
#define LIMIT_DOOR_X 2.0f
#define FAN_X 2.5f           // fast changes compared with the empty room. In our recordings (17 Dec): fan 96% of the time, walking 0%, empty 0%
void det_step(int64_t now_us, float limit_x, det_status_t *out);     // call every 0.5 s
void det_relearn(void);
