#include "cloud.h"
#include <string.h>
#include "sdkconfig.h"
#ifdef HAVE_AWS            // set by CMakeLists.txt when the private files exist
#include "aws_config.h"    // AWS_HOST, AWS_DEVICE
#include "mqtt_client.h"
#include "cJSON.h"

#ifndef AWS_PORT
#define AWS_PORT 8883
#endif
#define TOPIC(x) "kg/" AWS_DEVICE "/" x
extern const char ca_pem[] asm("_binary_aws_ca_pem_start"), cert_pem[] asm("_binary_aws_cert_pem_start"), key_pem[] asm("_binary_aws_key_pem_start");
static esp_mqtt_client_handle_t s_mqtt;
static volatile bool s_up;
static cloud_cmd_fn s_on_cmd;

static void command(const char *data, int len)
{
    cJSON *j = cJSON_ParseWithLength(data, len);
    const char *c = cJSON_GetStringValue(cJSON_GetObjectItem(j, "cmd")), *m = cJSON_GetStringValue(cJSON_GetObjectItem(j, "mode"));
    const cJSON *n = cJSON_GetObjectItem(j, "minutes");
    if (!c) c = "";
    if (!strcmp(c, "yes")) s_on_cmd('y', 0);
    else if (!strcmp(c, "no")) s_on_cmd('j', 0);
    else if (!strcmp(c, "simulate")) s_on_cmd('s', 0);
    else if (!strcmp(c, "ours")) s_on_cmd('k', 0);
    else if (!strcmp(c, "learn")) s_on_cmd('L', 0);
    else if (!strcmp(c, "pause") && cJSON_IsNumber(n) && n->valueint >= 1 && n->valueint <= 600) s_on_cmd('e', n->valueint);
    else if (!strcmp(c, "mode") && m) {
        char k = !strcmp(m, "auto") ? 'x' : !strcmp(m, "away") ? 'a' : !strcmp(m, "home") ? 'h' : !strcmp(m, "night") ? 'n' : 0;
        if (k) s_on_cmd(k, 0);
    }
    cJSON_Delete(j);
}

static void on_mqtt(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    esp_mqtt_event_handle_t e = data;
    if (id == MQTT_EVENT_CONNECTED) {
        s_up = true;
        esp_mqtt_client_subscribe(s_mqtt, TOPIC("cmd"), 1);
        esp_mqtt_client_enqueue(s_mqtt, TOPIC("event"), "{\"kind\":\"online\",\"text\":\"Home device is online\"}", 0, 1, 0, true);
    } else if (id == MQTT_EVENT_DISCONNECTED) s_up = false;
    else if (id == MQTT_EVENT_DATA && e->data_len == e->total_data_len && e->data_len < 300) command(e->data, e->data_len);
}

void cloud_start(cloud_cmd_fn on_cmd)
{
    s_on_cmd = on_cmd;
    esp_mqtt_client_config_t c = {
        .broker = {.address = {.hostname = AWS_HOST, .port = AWS_PORT, .transport = MQTT_TRANSPORT_OVER_SSL}, .verification.certificate = ca_pem},
        .credentials = {.client_id = AWS_DEVICE, .authentication = {.certificate = cert_pem, .key = key_pem}},
        .session = {.keepalive = 30, .last_will = {.topic = TOPIC("event"), .msg = "{\"kind\":\"offline\"}", .qos = 1}},
        .network = {.reconnect_timeout_ms = 5000, .timeout_ms = 8000},
        .buffer = {.size = 1024, .out_size = 1536}, .outbox.limit = 12 * 1024, .task.priority = 3,
    };
    s_mqtt = esp_mqtt_client_init(&c);
    esp_mqtt_client_register_event(s_mqtt, MQTT_EVENT_ANY, on_mqtt, NULL);
    esp_mqtt_client_start(s_mqtt);
}
void cloud_live(const char *json) { if (s_up) esp_mqtt_client_enqueue(s_mqtt, TOPIC("live"), json, 0, 0, 0, true); }
void cloud_family(const char *json) { if (s_up) esp_mqtt_client_enqueue(s_mqtt, TOPIC("family"), json, 0, 0, 0, true); }
void cloud_event(const char *json) { if (s_mqtt) esp_mqtt_client_enqueue(s_mqtt, TOPIC("event"), json, 0, 1, 0, true); }
bool cloud_connected(void) { return s_up; }
#else
void cloud_start(cloud_cmd_fn on_cmd) {}
void cloud_live(const char *json) {}
void cloud_family(const char *json) {}
void cloud_event(const char *json) {}
bool cloud_connected(void) { return false; }
#endif
