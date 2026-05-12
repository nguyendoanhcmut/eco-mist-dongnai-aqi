import test from 'node:test';
import assert from 'node:assert/strict';
import { getUserLocation, HCM_CENTER, USER_LOCATION } from './config.js';

test('getUserLocation always returns the fixed HCMC coordinate without browser geolocation', async () => {
  const originalNavigator = globalThis.navigator;
  let geolocationCalls = 0;

  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      geolocation: {
        getCurrentPosition() {
          geolocationCalls += 1;
          throw new Error('browser geolocation must not be requested');
        },
        watchPosition() {
          geolocationCalls += 1;
          throw new Error('browser geolocation must not be watched');
        },
      },
    },
  });

  try {
    const location = await getUserLocation();

    assert.equal(geolocationCalls, 0);
    assert.deepEqual(HCM_CENTER, [106.7009, 10.7769]);
    assert.equal(location.lat, 10.7769);
    assert.equal(location.lng, 106.7009);
    assert.equal(location.label, USER_LOCATION.label);
    assert.equal(location.fallback, true);
  } finally {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: originalNavigator,
    });
  }
});
