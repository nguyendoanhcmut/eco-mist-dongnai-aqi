import test from 'node:test';
import assert from 'node:assert/strict';
import { createHermesCallbackDispatch } from './useHermes.js';

test('createHermesCallbackDispatch forwards direct App callbacks without nested onToolAction object', () => {
  const appCallbacks = {
    get_route() {
      return { routes: [{ id: 'route-b' }] };
    },
    search_places() {
      return { places: [] };
    },
  };

  const callbacks = createHermesCallbackDispatch(appCallbacks);

  assert.equal(callbacks, appCallbacks);
  assert.equal(typeof callbacks.get_route, 'function');
  assert.notDeepEqual(callbacks, { onToolAction: appCallbacks });
  assert.notEqual(typeof callbacks.onToolAction, 'object');
});

test('createHermesCallbackDispatch preserves functional tool dispatcher shape', async () => {
  const calls = [];
  const dispatcher = async (toolName, args) => {
    calls.push({ toolName, args });
    return { ok: true };
  };

  const callbacks = createHermesCallbackDispatch(dispatcher);
  const result = await callbacks.onToolAction('get_route', { placeName: 'Công viên Tao Đàn' });

  assert.equal(typeof callbacks.onToolAction, 'function');
  assert.equal(result.ok, true);
  assert.deepEqual(calls, [{ toolName: 'get_route', args: { placeName: 'Công viên Tao Đàn' } }]);
});
