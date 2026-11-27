import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const locationModule =
  "data:text/javascript," +
  encodeURIComponent(`
  export const device = {};
  export const Accuracy = { High: 4 };
  export const requestForegroundPermissionsAsync = async () => ({ granted: device.granted });
  export const getCurrentPositionAsync = (options) => device.measure(options);
  export const getLastKnownPositionAsync = () => device.previous();
`);
const { device, Accuracy } = await import(locationModule);
const hooks = registerHooks({
  resolve(name, context, next) {
    return name === "expo-location"
      ? { url: locationModule, shortCircuit: true }
      : next(name, context);
  },
});
const { locateForLetter } = await import("../src/letter-location.ts");
hooks.deregister();

test("place letters require permission and a recent, accurate foreground fix", async (t) => {
  const coords = { latitude: 37.56, longitude: 126.92, accuracy: 10 };
  const yesterday = { coords, timestamp: Date.now() - 86_400_000 };
  device.previous = t.mock.fn(async () => yesterday);
  device.measure = t.mock.fn(async () => {
    throw Error("No signal");
  });
  device.granted = false;
  await assert.rejects(locateForLetter(), /위치 권한/);
  assert.equal(device.measure.mock.callCount(), 0);

  device.granted = true;
  await assert.rejects(locateForLetter(), /지금 위치/);
  assert.equal(device.previous.mock.callCount(), 0);
  device.measure = async () => yesterday;
  await assert.rejects(locateForLetter(), /최근 위치/);
  for (const accuracy of [null, -1, 201]) {
    device.measure = async () => ({
      coords: { ...coords, accuracy },
      timestamp: Date.now(),
    });
    await assert.rejects(locateForLetter(), /정확하지 않아요/);
  }
  device.measure = async (options) => {
    assert.equal(options.accuracy, Accuracy.High);
    return { coords, timestamp: Date.now() };
  };
  assert.deepEqual(await locateForLetter(), {
    lat: coords.latitude,
    lng: coords.longitude,
  });
});
