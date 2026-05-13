import test from 'node:test';
import assert from 'node:assert/strict';
import { startGpsWatch, stopGpsWatch } from './gpsLocation.js';

test('GPS watchPosition is not invoked until the explicit current-location action starts it', () => {
  let watchCalls = 0;
  const geolocation = {
    watchPosition() {
      watchCalls += 1;
      return 42;
    },
    clearWatch() {},
  };

  assert.equal(watchCalls, 0);
  const watcher = startGpsWatch({ geolocation, onSuccess() {}, onError() {} });

  assert.equal(watchCalls, 1);
  assert.equal(watcher.watchId, 42);
  assert.equal(typeof watcher.stop, 'function');
});

test('GPS denial or unavailable geolocation reports an error without throwing, leaving fallback origin usable', () => {
  const errors = [];
  const denied = {
    watchPosition(_success, error) {
      error({ code: 1, message: 'User denied Geolocation' });
      return 7;
    },
    clearWatch() {},
  };

  const watcher = startGpsWatch({
    geolocation: denied,
    onSuccess() {
      throw new Error('success should not run');
    },
    onError(error) {
      errors.push(error);
    },
  });

  assert.equal(watcher.watchId, 7);
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /denied/i);

  const unavailable = startGpsWatch({ geolocation: null, onError(error) { errors.push(error); } });
  assert.equal(unavailable.ok, false);
  assert.equal(errors.length, 2);
  assert.match(errors[1].message, /không khả dụng|unavailable/i);
});

test('manual origin override can stop and clear an active GPS watch ref', () => {
  const cleared = [];
  const watcherRef = {
    current: {
      watchId: 99,
      stop() {
        cleared.push(99);
      },
    },
  };

  const result = stopGpsWatch(watcherRef);

  assert.equal(result, null);
  assert.deepEqual(cleared, [99]);
  assert.equal(watcherRef.current, null);
});
