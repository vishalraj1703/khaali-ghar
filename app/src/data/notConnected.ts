// Live data source until aws.ts exists. It never receives an update, so the app
// shows "Device offline" after 15 seconds, the same as when the real boards are off.

import type { DataSource } from "./types";

export const notConnected: DataSource = {
  subscribeLive: () => () => {},
  getEvents: async () => [],
  getActiveAlert: async () => null,
  subscribeAlerts: (onAlert) => {
    onAlert(null);
    return () => {};
  },
  answerAlert: async () => {},
  setArmed: async () => {},
  expectSomeone: async () => {},
  simulateMovement: async () => {},
  getFamily: async () => ({ people: [], neighbour: "" }),
};
