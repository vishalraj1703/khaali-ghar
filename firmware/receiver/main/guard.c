#include "guard.h"
#include <string.h>
#include <stdio.h>

// true if t (0 = never) was within the last n ms
static bool within(uint32_t now, uint32_t t, uint32_t n) { return t && now - t <= n; }
static bool passed(uint32_t now, uint32_t t) { return (int32_t)(now - t) >= 0; }
#define NZ(x) ((x) ? (x) : 1)

void guard_init(guard_t *g, guard_mode_t set, guard_event_fn event)
{
    memset(g, 0, sizeof *g);
    g->set = set; g->event = event; g->fam = -1;
}

static guard_mode_t choose(const guard_t *g, const guard_in_t *in)
{
    if (g->set != MODE_AUTO) return g->set;
    if (in->family_home != 1) return MODE_AWAY;
    if (in->minute >= NIGHT_FROM || (in->minute >= 0 && in->minute < NIGHT_TO)) return MODE_NIGHT;
    return MODE_HOME;
}

static void close_alert(guard_t *g) { g->alert = ALERT_NONE; g->family_check = false; g->entry = false; }

void guard_set(guard_t *g, guard_mode_t set, uint32_t ms)
{
    g->set = set; g->quiet_until = 0; close_alert(g);
    if (set == MODE_AWAY) g->learn_at = NZ(ms + LEAVE_MS);
}

void guard_pause(guard_t *g, int minutes, uint32_t ms) { close_alert(g); g->quiet_until = NZ(ms + minutes * 60000u); }

static void alarm_on(guard_t *g, uint32_t ms)
{
    g->alert = ALERT_ALARM; g->family_check = false; g->deadline = ms + SIREN_MS;
    g->event("alarm", g->by_door ? "Alarm on: someone came in through the door" : "Alarm on: movement at home");
}

void guard_answer(guard_t *g, bool yes, uint32_t ms)
{
    if (g->alert == ALERT_NONE) return;
    if (yes) { g->event("answered_yes", "Family said it is one of them"); guard_pause(g, YES_QUIET_MS / 60000, ms); }
    else if (g->alert == ALERT_ASKING) { g->event("answered_no", "Family said it is not them"); alarm_on(g, ms); }
}

void guard_step(guard_t *g, const guard_in_t *in)
{
    uint32_t t = in->ms;
    if (!g->started) { g->started = true; g->learn_at = NZ(t + LEAVE_MS); g->mode = choose(g, in); }

    if (in->family_home != g->fam) {                          // a phone left or came back
        int before = g->fam; g->fam = in->family_home;
        if (in->family_home == 0) { g->event("family_left", "All family phones have left"); if (g->set == MODE_AUTO) { g->learn = true; g->learn_at = 0; } }
        if (in->family_home == 1 && before == 0) {
            g->event("family_home", "A family phone is home");
            if (g->alert == ALERT_ASKING) close_alert(g);     // it was the family coming in
            else if (g->alert == ALERT_ALARM) {               // stop the siren, but ask if everything is OK
                g->alert = ALERT_ASKING; g->family_check = true; g->deadline = t + ASK_AWAY_MS;
                g->event("alert_sent", "A family phone is home. Is everything OK?");
            }
        }
    }
    guard_mode_t m = choose(g, in);
    if (m != g->mode) {
        if (m == MODE_HOME) g->event("disarmed", "Family is home, alarm is off");
        else g->event("armed", m == MODE_NIGHT ? "Night guard is on" : "Guard is on");
        g->mode = m; g->entry = false;
        if (m == MODE_HOME && !g->family_check) close_alert(g);
    }
    if (g->learn_at && passed(t, g->learn_at)) { g->learn_at = 0; g->learn = true; }

    // the doorway: did someone come in, or go out?
    if (in->door && !g->was_door && !g->entry) {
        if (within(t, g->last_person, 10000)) g->out_at = NZ(t);                       // movement inside first: going out
        else if (within(t, g->out_at, OUT_BACK_MS)) g->out_at = 0;                     // went out and is back
        else { g->entry = true; g->entry_at = t; }                                     // the room was quiet: coming in
    }
    if (in->door) g->last_door = NZ(t);
    g->was_door = in->door;
    if (g->entry && t - g->entry_at > 30000 && !in->moving) g->entry = false;
    if (in->person) g->last_person = NZ(t);
    if (in->moving) g->last_move = NZ(t);

    if (!in->ready || g->learn_at || g->learn) { g->was_moving = in->moving; return; }  // the room is not learned yet
    bool quiet = g->quiet_until && !passed(t, g->quiet_until);
    if (in->moving && !g->was_moving && !within(t, g->seen, 60000)) { g->event("movement", "Movement at home"); g->episode = true; g->move_from = t; }
    if (in->moving) g->seen = NZ(t);
    g->was_moving = in->moving;
    if (g->episode && !within(t, g->last_move, 60000)) {      // quiet for a minute: write down how long it lasted
        char text[48]; unsigned s = (g->last_move - g->move_from) / 1000 + 1;
        if (s < 90) snprintf(text, sizeof text, "Movement stopped. It lasted %u seconds", s);
        else snprintf(text, sizeof text, "Movement stopped. It lasted %u minutes", (s + 30) / 60);
        g->episode = false; g->event("movement_end", text);
    }

    if (g->alert == ALERT_NONE && in->moving && !quiet) {
        bool go = g->mode == MODE_AWAY || (g->mode == MODE_NIGHT && g->entry);
        if (go) {
            g->by_door = g->entry || within(t, g->last_door, 60000); g->entry = false;
            g->alert = ALERT_ASKING; g->deadline = t + (g->mode == MODE_NIGHT ? ASK_NIGHT_MS : ASK_AWAY_MS);
            if (g->fam == 0) g->event("alert_sent", g->by_door ? "Someone came in and no family phone is here. Is it one of you?" : "Movement at home and no family phone is here. Is it one of you?");
            else g->event("alert_sent", g->by_door ? "Someone came in through the door. Is it one of you?" : "Movement at home. Is it one of you?");
        }
    } else if (g->alert == ALERT_ASKING && passed(t, g->deadline)) {
        if (g->family_check) { g->event("no_answer", "No reply. A family phone is home, so the alarm stays off"); close_alert(g); }
        else if (within(t, g->last_move, 60000)) { g->event("no_answer", "No reply, and movement continues"); alarm_on(g, t); }
        else { g->event("no_answer", "No reply, but the movement stopped"); close_alert(g); }
    } else if (g->alert == ALERT_ALARM && passed(t, g->deadline)) close_alert(g);
}
