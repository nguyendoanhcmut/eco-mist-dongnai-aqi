import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_DEMO_DESTINATION, DEFAULT_DEMO_ORIGIN, getUserLocation, HCM_CENTER, USER_LOCATION } from './config.js';

test('getUserLocation returns the default demo origin without passive browser geolocation', async () => {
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
    assert.equal(location.lat, DEFAULT_DEMO_ORIGIN.lat);
    assert.equal(location.lng, DEFAULT_DEMO_ORIGIN.lng);
    assert.equal(location.label, 'Ga Metro Thảo Điền');
    assert.equal(DEFAULT_DEMO_DESTINATION.label, 'ĐH Bách Khoa TP.HCM cơ sở Lý Thường Kiệt');
    assert.notEqual(location.label, 'Bến Thành');
    assert.equal(location.label, USER_LOCATION.label);
    assert.equal(location.fallback, true);
  } finally {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: originalNavigator,
    });
  }
});
