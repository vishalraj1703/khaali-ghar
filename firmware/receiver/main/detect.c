#include "detect.h"
#include <math.h>
#include <string.h>
#include <stdlib.h>
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"

#define NSUB 32              // subcarriers used per link
#define MERGE_US 16000       // packets closer than this are averaged into one, to save memory (checked on the test 3 recordings)
#define RING 336             // merged packets kept per link, at least 5.3 s
#define N 300                // 5 s at 60 samples a second
#define LEARN_STEPS 30       // 15 s of decisions to learn the empty room
#define RATIO 1.2f

typedef struct {
    int len, nsub, warm;                 // packet length in use, chosen subcarriers, packets seen
    int other;                           // how far packets of another length are ahead
    float msum[192];
    uint8_t idx[NSUB];
    int head, count;
    float acc[NSUB]; int64_t acc_t, last_t; int nacc;   // packets being merged
    int64_t t[RING];
    uint16_t v[RING][NSUB];              // amplitude / packet mean, times 10000
    float learn_s[LEARN_STEPS], learn_f[LEARN_STEPS];
    int nlearn;
    float base_s, base_f;
    int nrecent;                         // decisions collected for the self-correction below
} link_buf_t;

static link_buf_t *L[DET_LINKS];
static link_buf_t *snap;     // copy of one link, so the slow maths runs without blocking new packets
static SemaphoreHandle_t mu;
static float hann[N], cosT[N], sinT[N];

void det_init(void)
{
    mu = xSemaphoreCreateMutex();
    for (int i = 0; i < DET_LINKS; i++) L[i] = calloc(1, sizeof(link_buf_t));
    snap = malloc(sizeof(link_buf_t));
    for (int j = 0; j < N; j++) {
        hann[j] = 0.5f - 0.5f * cosf(2 * (float)M_PI * j / (N - 1));
        cosT[j] = cosf(2 * (float)M_PI * j / N); sinT[j] = sinf(2 * (float)M_PI * j / N);
    }
}

static int cmpf(const void *a, const void *b) { float x = *(float *)a, y = *(float *)b; return (x > y) - (x < y); }
static float median(float *v, int n) { qsort(v, n, sizeof(float), cmpf); return n % 2 ? v[n / 2] : (v[n / 2 - 1] + v[n / 2]) / 2; }

void det_push(int link, int64_t t_us, const int8_t *buf, int len)
{
    link_buf_t *b = L[link];
    int nsc = len / 2;
    if (nsc > 192) return;
    float amp[192];
    for (int i = 0; i < nsc; i++) amp[i] = sqrtf((float)buf[2 * i] * buf[2 * i] + (float)buf[2 * i + 1] * buf[2 * i + 1]);
    xSemaphoreTake(mu, portMAX_DELAY);
    if (b->len == 0) b->len = len;
    if (len == b->len) { if (b->other) b->other--; }
    else if (++b->other < 100) { xSemaphoreGive(mu); return; }   // keep one packet type per link
    else { memset(b, 0, sizeof *b); b->len = len; }              // ours was the rare type: start again with the common one
    if (b->warm < 100) {                                 // first 100 packets: find the strong subcarriers
        for (int i = 0; i < nsc; i++) b->msum[i] += amp[i];
        if (++b->warm == 100) {
            float m[192], tmp[192]; int nz = 0;
            for (int i = 0; i < nsc; i++) { m[i] = b->msum[i] / 100; if (m[i] > 0) tmp[nz++] = m[i]; }
            float thr = nz ? 0.25f * median(tmp, nz) : 0;
            int good[192], ng = 0;
            for (int i = 0; i < nsc; i++) if (m[i] > thr) good[ng++] = i;
            int step = 4; while (ng / step > NSUB) step++;
            b->nsub = 0;
            for (int i = 0; i < ng && b->nsub < NSUB; i += step) b->idx[b->nsub++] = good[i];
        }
        xSemaphoreGive(mu); return;
    }
    float mean = 0; int cnt = 0;                         // packet mean over the strong subcarriers
    for (int i = 0; i < nsc; i++) if (b->msum[i] / 100 > 0) { mean += amp[i]; cnt++; }
    mean = cnt ? mean / cnt : 1;
    if (mean <= 0) { xSemaphoreGive(mu); return; }
    if (b->nacc && t_us - b->acc_t >= MERGE_US) {        // the merged packet is complete: store it
        int h = b->head; b->t[h] = b->acc_t + (b->last_t - b->acc_t) / 2;
        for (int k = 0; k < b->nsub; k++) { float x = b->acc[k] / b->nacc * 10000; b->v[h][k] = x > 65535 ? 65535 : (uint16_t)x; b->acc[k] = 0; }
        b->head = (h + 1) % RING; if (b->count < RING) b->count++;
        b->nacc = 0;
    }
    if (!b->nacc) b->acc_t = t_us;
    b->last_t = t_us; b->nacc++;
    for (int k = 0; k < b->nsub; k++) b->acc[k] += amp[b->idx[k]] / mean;
    xSemaphoreGive(mu);
}

// Slow and fast change of one link over the last 5 s. Returns false if there is not enough data.
static bool bands(link_buf_t *b, int64_t now, float *qs, float *qf)
{
    static float x[N], sp[NSUB], fp[NSUB];
    int n = b->count; if (n < 125 || b->nsub == 0) return false;
    int first = (b->head - n + RING) % RING, last = (b->head - 1 + RING) % RING;
    int64_t tend = b->t[last];
    if (now - tend > 2000000 || tend - b->t[first] < 5000000) return false;
    // count packets in the last 5.2 s
    int in = 0; for (int i = 0; i < n; i++) if (b->t[(first + i) % RING] > tend - 5200000) in++;
    if (in < 125) return false;
    for (int k = 0; k < b->nsub; k++) {
        int p = first; float mean = 0;
        for (int j = 0; j < N; j++) {                     // linear interpolation onto a 60 Hz grid
            int64_t g = tend - 5000000 + (int64_t)j * 1000000 / 60;
            int nx = (p + 1) % RING;
            while (nx != b->head && b->t[nx] <= g) { p = nx; nx = (p + 1) % RING; }
            float y;
            if (b->t[p] >= g || nx == b->head) y = b->v[p][k];
            else y = b->v[p][k] + (b->v[nx][k] - b->v[p][k]) * (float)(g - b->t[p]) / (float)(b->t[nx] - b->t[p]);
            x[j] = y; mean += y;
        }
        mean /= N;
        for (int j = 0; j < N; j++) x[j] = (x[j] / mean - 1) * hann[j];
        float s = 0, f = 0;
        for (int q = 2; q <= 99; q++) {                   // bins: 0.3-3 Hz = 2..14, 8-20 Hz = 40..99
            if (q == 15) q = 40;
            float re = 0, im = 0; int idx = 0;
            for (int j = 0; j < N; j++) { re += x[j] * cosT[idx]; im -= x[j] * sinT[idx]; idx += q; if (idx >= N) idx -= N; }
            float pw = re * re + im * im;
            if (q <= 14) s += pw; else f += pw;
        }
        sp[k] = s; fp[k] = f;
    }
    *qs = sqrtf(median(sp, b->nsub)); *qf = sqrtf(median(fp, b->nsub));
    return true;
}

void det_step(int64_t now, float limit_x, det_status_t *o)
{
    static int run, fan;
    bool any = false, fast = false, learning = false; float level = 0; int left = 0, learned = 0;
    for (int i = 0; i < DET_LINKS; i++) {
        det_link_t *d = &o->link[i]; float qs, qf;
        memset(d, 0, sizeof *d);
        xSemaphoreTake(mu, portMAX_DELAY);
        memcpy(snap, L[i], sizeof *snap);
        xSemaphoreGive(mu);
        if (!bands(snap, now, &qs, &qf)) continue;
        d->ok = true;
        xSemaphoreTake(mu, portMAX_DELAY);
        link_buf_t *b = L[i];
        if (b->nlearn < LEARN_STEPS) {
            b->learn_s[b->nlearn] = qs; b->learn_f[b->nlearn] = qf;
            if (++b->nlearn == LEARN_STEPS) { b->base_s = median(b->learn_s, LEARN_STEPS); b->base_f = median(b->learn_f, LEARN_STEPS); b->nrecent = 0; }
        } else {                          // if 15 s are much quieter than the learned room, someone was moving while it learned
            b->learn_s[b->nrecent] = qs; b->learn_f[b->nrecent] = qf;
            if (++b->nrecent == LEARN_STEPS) {
                float ms = median(b->learn_s, LEARN_STEPS), mf = median(b->learn_f, LEARN_STEPS);
                if (ms < 0.7f * b->base_s) { b->base_s = ms; b->base_f = mf; }
                b->nrecent = 0;
            }
        }
        bool ready = b->nlearn >= LEARN_STEPS; float bs = b->base_s, bf = b->base_f;
        if (!ready && LEARN_STEPS - b->nlearn > left) left = LEARN_STEPS - b->nlearn;
        xSemaphoreGive(mu);
        if (!ready) { learning = true; continue; }
        learned++;
        d->learned = true;
        d->slow_x = qs / bs; d->fast_x = qf / bf;
        d->person_like = d->slow_x >= limit_x && d->slow_x / d->fast_x >= RATIO;
        fast |= d->fast_x >= FAN_X;
        any |= d->person_like; if (d->slow_x > level) level = d->slow_x;
    }
    learning = !learned;      // one learned link is enough, so a link that drops out and returns never blinds the other
    run = learning ? 0 : (any ? run + 1 : 0);
    fan = !learning && fast && !any ? fan + 1 : 0;
    o->run = run; o->fan = fan; o->level = level; o->learning_left = learning ? (left ? left : LEARN_STEPS) : 0;
}

void det_relearn(void)
{
    xSemaphoreTake(mu, portMAX_DELAY);
    for (int i = 0; i < DET_LINKS; i++) L[i]->nlearn = 0;
    xSemaphoreGive(mu);
}
