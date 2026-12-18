// PC test of receiver/main/guard.c with made-up situations. Build: cl /I..\receiver\main guard_test.c ..\receiver\main\guard.c
#include "guard.h"
#include <stdio.h>
#include <string.h>
static char log_[4096]; static uint32_t T; static guard_t g; static guard_in_t in; static int fails;
static char said[100];
static void ev(const char *k, const char *x) { strcat(log_, k); strcat(log_, " "); if (!strcmp(k, "alert_sent") || !strcmp(k, "movement_end")) strcpy(said, x); }
static void begin(guard_mode_t m, int fam, int minute)
{
    T = 1000; log_[0] = 0; memset(&in, 0, sizeof in); in.family_home = fam; in.minute = minute; guard_init(&g, m, ev);
}
static void run(int sec) { for (int i = 0; i < sec * 2; i++) { in.ms = T; guard_step(&g, &in); if (g.learn) { g.learn = false; in.ready = true; } T += 500; } }
static void move(int sec) { in.person = 1; run(3); in.moving = 1; run(sec); in.person = in.moving = 0; run(2); }
static void door(void) { in.door = 1; run(2); in.door = 0; }
static void check(const char *name, int ok) { printf("%-62s %s\n", name, ok ? "ok" : "FAIL"); if (!ok) { fails++; printf("   events: %s alert=%d mode=%d\n", log_, g.alert, g.mode); } }
#define HAS(x) (strstr(log_, x) != NULL)
int main(void)
{
    begin(MODE_AUTO, 0, 720); run(70); door(); run(2); move(20); check("away: entry asks first, no alarm yet", HAS("alert_sent") && g.alert == ALERT_ASKING && g.by_door);
    move(110); check("away: no reply and still moving -> alarm", HAS("no_answer alarm"));
    run(200); check("siren stops by itself", g.alert == ALERT_NONE);
    begin(MODE_AUTO, 0, 720); run(70); move(5); run(130); check("away: no reply, movement stopped -> no alarm", HAS("no_answer") && !HAS("alarm"));
    begin(MODE_AUTO, 0, 720); run(70); move(5); guard_answer(&g, true, T); move(300); check("away: YES -> quiet, no alarm, no new question", !HAS("alarm") && g.alert == ALERT_NONE);
    run(1800); log_[0] = 0; move(5); check("away: asks again 30 minutes after YES", HAS("alert_sent"));
    begin(MODE_AUTO, 0, 720); run(70); move(5); guard_answer(&g, false, T); check("away: NO -> alarm at once", g.alert == ALERT_ALARM);
    in.family_home = 1; run(1); check("family phone returns in alarm -> siren off, asks if OK", g.alert == ALERT_ASKING && HAS("family_home"));
    run(130); check("   ... and no reply keeps the siren off", g.alert == ALERT_NONE);
    begin(MODE_AUTO, 0, 720); run(70); door(); move(5); in.family_home = 1; run(5); move(200); check("owner comes home: question closes, no alarm", !HAS("alarm") && g.alert == ALERT_NONE && g.mode == MODE_HOME);
    begin(MODE_AUTO, 1, 720); run(70); door(); run(15); move(300); check("home in the day: movement in history, no question", HAS("movement") && !HAS("alert_sent"));
    in.family_home = 0; run(5); check("last phone leaves -> guard turns on by itself", g.mode == MODE_AWAY && HAS("armed"));
    begin(MODE_AUTO, 1, 120); run(70); move(60); check("night: family moving inside -> no question", !HAS("alert_sent") && g.mode == MODE_NIGHT);
    run(30); log_[0] = 0; move(5); door(); run(120); door(); run(2); move(20); check("night: goes out, back in 2 minutes -> no question", !HAS("alert_sent"));
    run(400); log_[0] = 0; door(); run(3); move(5); check("night: someone comes in from a quiet room -> asks", HAS("alert_sent") && g.by_door);
    move(70); check("night: no reply in 1 minute -> alarm", HAS("alarm"));
    begin(MODE_AUTO, 1, 1379); run(70); in.minute = 1380; run(1); check("23:00 -> night guard by itself", g.mode == MODE_NIGHT); in.minute = 300; run(1); check("05:00 -> back to home", g.mode == MODE_HOME);
    begin(MODE_AUTO, -1, -1); run(30); move(10); check("people still leaving: nothing happens", !HAS("alert_sent")); run(70); move(10); check("phones not known -> guard stays on", HAS("alert_sent"));
    begin(MODE_AWAY, 1, 720); run(70); guard_pause(&g, 60, T); move(60); check("expecting someone -> no question", !HAS("alert_sent"));
    begin(MODE_AUTO, 0, 720); T = 0xFFFFFFFFu - 60000; run(70); move(5); move(120); check("works when the 49-day clock wraps", HAS("alert_sent") && HAS("alarm"));
    begin(MODE_AUTO, 0, 720); run(70); door(); move(20); check("says that no family phone is here", strstr(said, "no family phone") != NULL);
    run(70); check("writes down how long the movement lasted", HAS("movement_end") && strstr(said, "seconds"));
    begin(MODE_AUTO, -1, 720); run(70); door(); move(20); check("phones not known -> does not claim it", !strstr(said, "no family phone"));
    printf(fails ? "%d FAILED\n" : "ALL PASSED\n", fails); return fails;
}
