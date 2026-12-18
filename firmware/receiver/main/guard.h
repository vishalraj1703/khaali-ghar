// What movement means, depending on who is home. No hardware in here, so firmware/tests/guard_test.c can test it on a PC.
//  AWAY  (all family phones left): movement -> ask the family -> NO, or no reply while it continues -> alarm
//  HOME  (family awake): movement is only written to the history
//  NIGHT (family home, 23:00-05:00): someone coming IN through the door -> ask -> alarm.
//        The family moving around inside, or going out and coming back within 5 minutes, is normal.
#pragma once
#include <stdint.h>
#include <stdbool.h>

typedef enum { MODE_AUTO, MODE_AWAY, MODE_HOME, MODE_NIGHT } guard_mode_t;
typedef enum { ALERT_NONE, ALERT_ASKING, ALERT_ALARM } guard_alert_t;

#define LEAVE_MS      60000      // after the guard is turned on by hand: time to leave before learning the room
#define ASK_AWAY_MS  120000      // how long the family has to answer
#define ASK_NIGHT_MS  60000
#define SIREN_MS     180000
#define YES_QUIET_MS 1800000     // after "YES, it's us": no new question for 30 minutes
#define OUT_BACK_MS  300000      // at night: went out and came back
#define NIGHT_FROM (23 * 60)
#define NIGHT_TO   (5 * 60)

typedef struct {
    uint32_t ms;                 // time since start
    int minute;                  // minute of the day, -1 if the clock is not set yet
    int family_home;             // 1 a family phone is home, 0 all have left, -1 not known (then the guard stays on)
    bool ready;                  // the empty room has been learned
    bool person;                 // the last decision looked like a person
    bool moving;                 // person-like for 3 s
    bool door;                   // doorway crossed just now
} guard_in_t;

typedef void (*guard_event_fn)(const char *kind, const char *text);
typedef struct {
    guard_mode_t set, mode;      // what was chosen, and what is active now
    guard_alert_t alert;
    uint32_t deadline;           // end of the question or of the siren
    bool by_door;                // this alert started at the door
    bool learn;                  // set when the empty room must be learned now; the caller clears it
    guard_event_fn event;
    // private
    int fam; bool started, episode, was_moving, was_door, entry, family_check;
    uint32_t learn_at, last_person, last_move, last_door, entry_at, out_at, quiet_until, seen, move_from;
} guard_t;

void guard_init(guard_t *g, guard_mode_t set, guard_event_fn event);
void guard_step(guard_t *g, const guard_in_t *in);   // call every 0.5 s
void guard_set(guard_t *g, guard_mode_t set, uint32_t ms);
void guard_answer(guard_t *g, bool yes, uint32_t ms);
void guard_pause(guard_t *g, int minutes, uint32_t ms);   // "Expecting someone"
