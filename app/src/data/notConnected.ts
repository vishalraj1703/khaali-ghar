// Live data source until AWS is set up. It never receives an update, so the app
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
  setAutomatic: async () => {},
  expectSomeone: async () => {},
  simulateMovement: async () => {},
  getReport: () => Promise.reject(new Error("not connected")),
  learnDevices: async () => {},
  getLayout: async () => null,
  saveLayout: () => Promise.reject(new Error("not connected")),
  learnRoom: () => Promise.reject(new Error("not connected")),
  getFamily: async () => ({ people: [], neighbour: "" }),
};
