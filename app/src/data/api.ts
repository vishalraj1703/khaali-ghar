// The ONLY way screens get data. Screens import from here, never from mock.ts or aws.ts.
//
// To connect AWS later: write aws.ts exporting `aws: DataSource`, import it here
// and replace `notConnected` below. No screen needs to change.

import type { DataSource } from "./types";
import { mock } from "./mock";
import { notConnected } from "./notConnected";
import { isDemo } from "./mode";

const source: DataSource = isDemo() ? mock : notConnected;

export const subscribeLive: DataSource["subscribeLive"] = (onLive) => source.subscribeLive(onLive);
export const getEvents: DataSource["getEvents"] = () => source.getEvents();
export const getActiveAlert: DataSource["getActiveAlert"] = () => source.getActiveAlert();
export const subscribeAlerts: DataSource["subscribeAlerts"] = (onAlert) => source.subscribeAlerts(onAlert);
export const answerAlert: DataSource["answerAlert"] = (id, answer) => source.answerAlert(id, answer);
export const setArmed: DataSource["setArmed"] = (on) => source.setArmed(on);
export const expectSomeone: DataSource["expectSomeone"] = (minutes) => source.expectSomeone(minutes);
export const simulateMovement: DataSource["simulateMovement"] = () => source.simulateMovement();
export const getFamily: DataSource["getFamily"] = () => source.getFamily();

export type * from "./types";
