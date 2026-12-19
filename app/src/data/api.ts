// The ONLY way screens get data. Screens import from here, never from mock.ts or aws.ts.
// Demo: mock.ts. Signed in: aws.ts. Not set up yet: notConnected.ts.

import type { DataSource } from "./types";
import { mock } from "./mock";
import { aws } from "./aws";
import { hasLogin } from "./auth";
import { notConnected } from "./notConnected";
import { isDemo } from "./mode";

const source: DataSource = isDemo() ? mock : hasLogin() ? aws : notConnected;

export const subscribeLive: DataSource["subscribeLive"] = (onLive) => source.subscribeLive(onLive);
export const getEvents: DataSource["getEvents"] = () => source.getEvents();
export const getActiveAlert: DataSource["getActiveAlert"] = () => source.getActiveAlert();
export const subscribeAlerts: DataSource["subscribeAlerts"] = (onAlert) => source.subscribeAlerts(onAlert);
export const answerAlert: DataSource["answerAlert"] = (id, answer) => source.answerAlert(id, answer);
export const setArmed: DataSource["setArmed"] = (on) => source.setArmed(on);
export const setAutomatic: DataSource["setAutomatic"] = () => source.setAutomatic();
export const expectSomeone: DataSource["expectSomeone"] = (minutes) => source.expectSomeone(minutes);
export const simulateMovement: DataSource["simulateMovement"] = () => source.simulateMovement();
export const simulateFan = () => source.simulateFan?.();
export const getReport: DataSource["getReport"] = (id) => source.getReport(id);
export const learnDevices: DataSource["learnDevices"] = () => source.learnDevices();
export const getLayout: DataSource["getLayout"] = () => source.getLayout();
export const saveLayout: DataSource["saveLayout"] = (layout) => source.saveLayout(layout);
export const learnRoom: DataSource["learnRoom"] = () => source.learnRoom();
export const getFamily: DataSource["getFamily"] = () => source.getFamily();

export type * from "./types";
