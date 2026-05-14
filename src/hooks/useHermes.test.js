import test from 'node:test';
import assert from 'node:assert/strict';
import { createHermesCallbackDispatch, runHermesTurn } from './useHermes.js';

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

function createTurnHarness({ sendHermes, compactIfNeeded = async (messages) => messages, callbacks = {}, context = {} } = {}) {
  let messages = [
    { role: 'assistant', content: 'Chào bạn, Agent đây.', isInitialGreeting: true },
  ];
  const busyRef = { current: false };
  const busyStates = [];

  return {
    get messages() {
      return messages;
    },
    get busy() {
      return busyRef.current;
    },
    get busyStates() {
      return busyStates;
    },
    send(text) {
      return runHermesTurn({
        text,
        getMessages: () => messages,
        busyRef,
        commitMessages(nextMessages) {
          messages = nextMessages;
        },
        setBusy(nextBusy) {
          busyStates.push(nextBusy);
        },
        compactIfNeeded,
        sendHermes,
        context,
        callbacks,
        personaMode: 'chill',
      });
    },
  };
}

test('runHermesTurn supports three sequential Agent messages without stuck busy state', async () => {
  const sent = [];
  const harness = createTurnHarness({
    async sendHermes(message, history) {
      sent.push({ message, history: history.map((item) => `${item.role}:${item.content}`) });
      return `reply:${message}`;
    },
  });

  for (const message of ['tin một', 'tin hai', 'tin ba']) {
    const result = await harness.send(message);
    assert.equal(result.sent, true);
    assert.equal(result.ok, true);
    assert.equal(harness.busy, false);
  }

  assert.deepEqual(sent.map((item) => item.message), ['tin một', 'tin hai', 'tin ba']);
  assert.equal(harness.messages.filter((message) => message.role === 'user').length, 3);
  assert.equal(harness.messages.filter((message) => message.role === 'assistant' && !message.isInitialGreeting).length, 3);
  assert.match(harness.messages.at(-1).content, /reply:tin ba/);
  assert.equal(harness.busyStates.at(-1), false);
  assert.equal(sent[2].history.some((line) => line.includes('reply:tin hai')), true);
});

test('runHermesTurn accepts follow-up messages after a route tool response settles', async () => {
  let routeCalls = 0;
  const harness = createTurnHarness({
    callbacks: {
      async get_route(args) {
        routeCalls += 1;
        assert.equal(args.placeName, 'ĐH Bách Khoa');
        return { routes: [{ id: 'route-hcmut' }], selectedPlace: { name: 'ĐH Bách Khoa' } };
      },
    },
    async sendHermes(message, history, context, callbacks) {
      if (/Bách Khoa/.test(message)) {
        const routeResult = await callbacks.get_route({ placeName: 'ĐH Bách Khoa' });
        assert.equal(routeResult.routes[0].id, 'route-hcmut');
        return 'Tuyến mát ước tính tới ĐH Bách Khoa đã sẵn trên bản đồ.';
      }

      assert.equal(history.some((item) => /ĐH Bách Khoa/.test(item.content)), true);
      return 'Follow-up vẫn trả lời bình thường.';
    },
  });

  await harness.send('chỉ đường tới ĐH Bách Khoa');
  assert.equal(routeCalls, 1);
  assert.equal(harness.busy, false);

  const followUp = await harness.send('gần đó có cà phê không?');
  assert.equal(followUp.sent, true);
  assert.equal(harness.busy, false);
  assert.match(harness.messages.at(-1).content, /Follow-up/);
});

test('runHermesTurn clears busy state and recovers after Agent errors', async () => {
  let requestCount = 0;
  const harness = createTurnHarness({
    async sendHermes(message) {
      requestCount += 1;
      if (requestCount === 1) {
        const error = new Error('network down https://127.0.0.1:8317/v1/chat/completions Bearer sk-secret 10.7769, 106.7009 tool_args {"fromLat":10}');
        error.stack = 'Error: network down\n    at internal/agent/file.js:10:2';
        throw error;
      }
      return `recovered:${message}`;
    },
  });

  const failed = await harness.send('suggest a quiet cafe');
  assert.equal(failed.sent, true);
  assert.equal(failed.ok, false);
  assert.equal(harness.busy, false);
  assert.match(harness.messages.at(-1).content, /Agent hit a connection snag|try again/i);
  assert.doesNotMatch(harness.messages.at(-1).content, /network down|https?:\/\/|8317|Bearer|sk-secret|10\.7769|106\.7009|tool_args|fromLat|internal/i);

  const recovered = await harness.send('nhắn lại sau lỗi');
  assert.equal(recovered.sent, true);
  assert.equal(recovered.ok, true);
  assert.equal(harness.busy, false);
  assert.match(harness.messages.at(-1).content, /recovered:nhắn lại sau lỗi/);
});

test('runHermesTurn prevents duplicate concurrent sends and clears pending for later messages', async () => {
  let releaseFirstReply;
  let requestCount = 0;
  const firstReplyPending = new Promise((resolve) => {
    releaseFirstReply = resolve;
  });
  const harness = createTurnHarness({
    async sendHermes(message) {
      requestCount += 1;
      if (message === 'đừng gửi trùng') await firstReplyPending;
      return `reply:${message}`;
    },
  });

  const first = harness.send('đừng gửi trùng');
  const duplicate = await harness.send('đừng gửi trùng');

  assert.equal(duplicate.sent, false);
  assert.equal(duplicate.reason, 'busy');
  assert.equal(requestCount, 1);
  assert.equal(harness.messages.filter((message) => message.role === 'user' && message.content === 'đừng gửi trùng').length, 1);

  releaseFirstReply();
  await first;
  assert.equal(harness.busy, false);

  const later = await harness.send('tin khác sau đó');
  assert.equal(later.sent, true);
  assert.equal(requestCount, 2);
  assert.match(harness.messages.at(-1).content, /reply:tin khác sau đó/);
});

test('Agent collapse-expand cycles do not reset request context or create connection failures', async () => {
  const collapseEvents = [];
  const sharedContext = {
    activeOrigin: { lat: 10.8012, lng: 106.7406, source: 'default', name: 'Ga Metro Thảo Điền' },
    routes: [{ id: 'route-visible' }],
  };
  const sharedCallbacks = {
    get_current_environment() {
      return { ok: true, aqi: 82 };
    },
  };
  const requestContexts = [];
  const harness = createTurnHarness({
    context: sharedContext,
    callbacks: sharedCallbacks,
    async sendHermes(message, history, context, callbacks) {
      requestContexts.push({ message, historyLength: history.length, sameContext: context === sharedContext, sameCallbacks: callbacks === sharedCallbacks });
      if (message === 'sau khi mở lại') {
        const environment = callbacks.get_current_environment();
        assert.equal(environment.ok, true);
      }
      return `reply:${message}`;
    },
  });

  const first = await harness.send('tin trước khi thu gọn');
  assert.equal(first.ok, true);
  assert.equal(harness.busy, false);
  collapseEvents.push('collapsed', 'expanded');

  const second = await harness.send('sau khi mở lại');
  assert.equal(second.ok, true);
  assert.equal(harness.busy, false);
  assert.deepEqual(collapseEvents, ['collapsed', 'expanded']);
  assert.deepEqual(requestContexts.map((item) => item.message), ['tin trước khi thu gọn', 'sau khi mở lại']);
  assert.equal(requestContexts.every((item) => item.sameContext), true);
  assert.equal(requestContexts.every((item) => item.sameCallbacks), true);
  assert.equal(requestContexts[1].historyLength > requestContexts[0].historyLength, true);
  assert.match(harness.messages.at(-1).content, /reply:sau khi mở lại/);
});

test('Agent unavailable state stays sanitized after collapse-expand and clears busy state', async () => {
  let requestCount = 0;
  const harness = createTurnHarness({
    async sendHermes(message) {
      requestCount += 1;
      if (requestCount <= 2) {
        throw new Error(`raw ${message} http://127.0.0.1:8317/v1/chat/completions Bearer sk-secret 10.8012,106.7406`);
      }
      return `recovered:${message}`;
    },
  });

  const beforeCollapse = await harness.send('directions to HCMUT');
  assert.equal(beforeCollapse.ok, false);
  assert.equal(harness.busy, false);
  assert.match(harness.messages.at(-1).content, /Agent hit a connection snag/);
  assert.doesNotMatch(harness.messages.at(-1).content, /127\.0\.0\.1|8317|Bearer|sk-secret|10\.8012|106\.7406|raw/);

  const afterCollapse = await harness.send('directions to HCMUT after reopening');
  assert.equal(afterCollapse.ok, false);
  assert.equal(harness.busy, false);
  assert.match(harness.messages.at(-1).content, /Agent hit a connection snag/);
  assert.doesNotMatch(harness.messages.at(-1).content, /127\.0\.0\.1|8317|Bearer|sk-secret|10\.8012|106\.7406|raw/);

  const recovered = await harness.send('try again');
  assert.equal(recovered.ok, true);
  assert.equal(harness.busy, false);
  assert.match(harness.messages.at(-1).content, /recovered:try again/);
});
