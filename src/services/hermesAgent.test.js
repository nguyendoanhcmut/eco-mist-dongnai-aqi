import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AGENT_TOOLS, executeToolCall, sendHermesMessage } from './hermesAgent.js';

const DESTINATION_A = {
  id: 'le-van-tam-park',
  name: 'Công viên Lê Văn Tám',
  lat: 10.7905,
  lng: 106.6931,
};

const DESTINATION_B = {
  id: 'tao-dan-park',
  name: 'Công viên Tao Đàn',
  lat: 10.7757,
  lng: 106.6925,
};

const HCMUT_DESTINATION = {
  id: 'dh-bach-khoa-ly-thuong-kiet',
  name: 'ĐH Bách Khoa TP.HCM cơ sở Lý Thường Kiệt',
  type: 'university',
  district: 'Quận 10',
  lat: 10.7724,
  lng: 106.6578,
  tags: ['đại học', 'hcmut', 'lý thường kiệt'],
  description_vi: 'Cơ sở Lý Thường Kiệt của ĐH Bách Khoa TP.HCM ở Quận 10.',
};

const GPS_ORIGIN = {
  id: 'gps-current-location',
  name: 'Vị trí hiện tại',
  source: 'gps',
  role: 'origin',
  lat: 10.80321,
  lng: 106.73456,
};

const RESTAURANT_RECOMMENDATION_PLACES = [
  { id: 'pham-ngoc-thach-greenway', name: 'Đường Phạm Ngọc Thạch', type: 'greenway', district: 'Quận 3', lat: 10.7825, lng: 106.6942, tags: ['cây xanh', 'đi bộ', 'nhà thờ'], description_vi: 'Đường rợp bóng cây nối trung tâm với hồ Con Rùa.' },
  { id: 'quan-bui-original', name: 'Quán Bụi Original', type: 'restaurant', district: 'Quận 3', lat: 10.7839, lng: 106.6907, tags: ['cơm Việt', 'đi nhóm', 'máy lạnh'], description_vi: 'Món Việt dễ chọn trong khu trung tâm.' },
  { id: 'propaganda-saigon', name: 'Propaganda Vietnamese Bistro', type: 'restaurant', district: 'Quận 1', lat: 10.7831, lng: 106.6994, tags: ['món Việt', 'trong nhà', 'trung tâm'], description_vi: 'Quán món Việt gần Nhà thờ Đức Bà.' },
  { id: 'cuc-gach-quan', name: 'Cục Gạch Quán', type: 'restaurant', district: 'Bình Thạnh', lat: 10.7917, lng: 106.7042, tags: ['món Việt', 'sân vườn', 'yên'], description_vi: 'Không gian nhà xưa, hợp bữa tối nhẹ.' },
];

function routeFor(destination) {
  return {
    id: `route-to-${destination.id}`,
    label: `Tuyến tới ${destination.name}`,
    source: 'osrm',
    geometry: {
      type: 'LineString',
      coordinates: [[106.7009, 10.7769], [destination.lng, destination.lat]],
    },
    duration: 480,
    distance: 1400,
    durationText: '8 phút',
    distanceText: '1.4 km',
    steps: [],
    aqiAverage: 42,
    environment: [],
    greenScore: 72,
    comfortScore: 81,
    comfortLabel: 'Dễ chịu',
    destinationId: destination.id,
  };
}

function jsonResponse(data, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    async json() {
      return data;
    },
  };
}

function assertNoRawFailureLeak(reply) {
  assert.doesNotMatch(reply, /Failed to fetch|network down|sentinel raw message|stack frame|at internal/i);
  assert.doesNotMatch(reply, /https?:\/\/|\/v1\/chat\/completions|8317/);
  assert.doesNotMatch(reply, /Bearer|sk-[A-Za-z0-9]|token|secret/i);
  assert.doesNotMatch(reply, /\b10\.\d{3,}\s*,\s*106\.\d{3,}\b/);
  assert.doesNotMatch(reply, /tool[_\s-]?args|get_route|fromLat|fromLng|toLat|toLng/i);
}

test('Agent visible route and recommendation replies have no local canned source branches', () => {
  const source = readFileSync(new URL('./hermesAgent.js', import.meta.url), 'utf8');

  assert.doesNotMatch(source, /tryLocalRouteDispatch|tryLocalRecommendationConfirmation|formatLocalRouteReply|tryLocalRouteClarification/);
  assert.doesNotMatch(source, /Đã tính tuyến|Đã chốt|Bản đồ đã cập nhật tuyến này|route tool chưa trả được tuyến/);
});

test('browser Hermes requests use same-origin path without authorization headers', async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedHeaders = {};
  let requestCount = 0;

  globalThis.fetch = async (url, options = {}) => {
    capturedUrl = String(url);
    capturedHeaders = options.headers || {};
    requestCount += 1;
    return jsonResponse({
      choices: [{
        message: {
          content: 'Got it, I can help from the app path without browser credentials.',
        },
      }],
    });
  };

  try {
    const reply = await sendHermesMessage('hello Agent', [], { routes: [] });

    assert.equal(requestCount, 1);
    assert.equal(capturedUrl, '/v1/chat/completions');
    assert.equal(capturedHeaders['Content-Type'], 'application/json');
    assert.equal(Object.hasOwn(capturedHeaders, 'Authorization'), false);
    assert.equal(Object.hasOwn(capturedHeaders, 'authorization'), false);
    assert.doesNotMatch(JSON.stringify(capturedHeaders), /Bearer|token|api[-_]?key|secret/i);
    assert.match(reply, /app path/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('client Hermes source has no CLIProxy credential field or bearer header construction', () => {
  const configSource = readFileSync(new URL('../config.js', import.meta.url), 'utf8');
  const hermesSource = readFileSync(new URL('./hermesAgent.js', import.meta.url), 'utf8');

  assert.doesNotMatch(configSource, /cliProxyKey|CLI_PROXY_AUTHORIZATION|CLI_PROXY_BEARER_TOKEN|CLIPROXY_API_KEY/);
  assert.doesNotMatch(hermesSource, /cliProxyKey|Authorization\s*['"]?\s*:|Bearer\s*\$\{|Bearer\s+[A-Za-z0-9._~+/=-]+/);
});

test('Agent persona prompt does not force Vietnamese for English route or recommendation replies', () => {
  const source = readFileSync(new URL('../airdebtData.js', import.meta.url), 'utf8');

  assert.doesNotMatch(source, /Trả lời bằng tiếng Việt/);
  assert.match(source, /ngôn ngữ.*user|user.*ngôn ngữ/i);
});

test('English recommendation and confirmation prompts keep Hermes-visible replies in English', async () => {
  const originalFetch = globalThis.fetch;
  const selectedCafe = {
    id: 'okkio-dinh-tien-hoang',
    name: 'Okkio Đinh Tiên Hoàng',
    type: 'cafe',
    district: 'Quận 3',
    lat: 10.7868,
    lng: 106.6960,
    tags: ['quiet', 'specialty', 'green'],
    description_vi: 'Không gian nhỏ gần các đường nhiều bóng cây.',
  };
  let phase = 'recommendation';
  let requestCount = 0;
  let routeCallbackArgs = null;

  globalThis.fetch = async (url, options) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    const body = JSON.parse(options.body);
    requestCount += 1;
    const systemPrompt = body.messages.find((message) => message.role === 'system')?.content || '';

    if (phase === 'recommendation') {
      assert.match(systemPrompt, /Detected user language:\s*English/);
      assert.match(systemPrompt, /Reply in English/);
      return jsonResponse({
        choices: [{
          message: {
            content: 'I’d keep it quiet with two cafe options:\n1. **Okkio Đinh Tiên Hoàng** — calmer seating near greener streets.\n2. **The Workshop Coffee** — indoor, focused, easy to sit longer.\nPick option 1 when you want me to draw the route.',
          },
        }],
      });
    }

    assert.match(systemPrompt, /Detected user language:\s*English/);
    assert.match(systemPrompt, /Reply in English/);
    if (requestCount === 2) {
      assert.equal(body.messages.some((message) => String(message.content || '').includes('Pick option 1')), true);
      return jsonResponse({
        choices: [{
          message: {
            content: '',
            tool_calls: [{
              id: 'call-route-english-confirmation',
              type: 'function',
              function: {
                name: 'get_route',
                arguments: JSON.stringify({ placeName: selectedCafe.name, preference: 'coolest' }),
              },
            }],
          },
        }],
      });
    }

    return jsonResponse({
      choices: [{
        message: {
          content: 'Option 1 is set. I put one practical estimated-cool route to Okkio on the map.',
        },
      }],
    });
  };

  try {
    const recommendationReply = await sendHermesMessage(
      'suggest a quiet cafe',
      [],
      {
        places: [selectedCafe],
        activeOrigin: GPS_ORIGIN,
        placeRegistry: [GPS_ORIGIN, selectedCafe],
      },
      {
        async get_route() {
          throw new Error('route should not run before confirmation');
        },
      },
    );

    assert.match(recommendationReply, /quiet|cafe|Pick option 1/i);
    assert.doesNotMatch(recommendationReply, /chưa vẽ|mình|tuyến mát|bạn chọn/i);

    phase = 'confirmation';
    const confirmationReply = await sendHermesMessage(
      'go with option 1',
      [
        { role: 'user', content: 'suggest a quiet cafe' },
        { role: 'assistant', content: recommendationReply },
      ],
      {
        places: [selectedCafe],
        activeOrigin: GPS_ORIGIN,
        placeRegistry: [GPS_ORIGIN, selectedCafe],
        routes: [],
      },
      {
        async get_route(args) {
          routeCallbackArgs = args;
          return { routes: [routeFor(selectedCafe)], selectedPlace: selectedCafe, preference: args.preference };
        },
      },
    );

    assert.equal(routeCallbackArgs.placeName, selectedCafe.name);
    assert.equal(routeCallbackArgs.fromLat, GPS_ORIGIN.lat);
    assert.equal(routeCallbackArgs.fromLng, GPS_ORIGIN.lng);
    assert.match(confirmationReply, /Option 1|estimated-cool route|Okkio/i);
    assert.doesNotMatch(confirmationReply, /Đã chốt|Đã tính tuyến|Bản đồ đã cập nhật|tuyến mát/i);
    assert.doesNotMatch(confirmationReply, /\b10\.\d{3,}\s*,\s*106\.\d{3,}\b/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Vietnamese recommendation and confirmation prompts remain Vietnamese', async () => {
  const originalFetch = globalThis.fetch;
  let requestCount = 0;
  let routeCallbackArgs = null;

  globalThis.fetch = async (url, options) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    const body = JSON.parse(options.body);
    requestCount += 1;
    const systemPrompt = body.messages.find((message) => message.role === 'system')?.content || '';
    assert.match(systemPrompt, /Detected user language:\s*Vietnamese/);
    assert.match(systemPrompt, /Trả lời bằng tiếng Việt/);

    if (requestCount === 1) {
      return jsonResponse({
        choices: [{
          message: {
            content: 'Có hai công viên ổn quanh đây:\n1. **Công viên Tao Đàn** — nhiều cây, dễ đi dạo.\n2. **Công viên Lê Văn Tám** — yên hơn một chút.\nChốt chỗ nào thì tôi mới vẽ tuyến.',
          },
        }],
      });
    }

    if (requestCount === 2) {
      return jsonResponse({
        choices: [{
          message: {
            content: '',
            tool_calls: [{
              id: 'call-route-vietnamese-confirmation',
              type: 'function',
              function: {
                name: 'get_route',
                arguments: JSON.stringify({ placeName: DESTINATION_B.name, preference: 'coolest' }),
              },
            }],
          },
        }],
      });
    }

    return jsonResponse({
      choices: [{
        message: {
          content: 'Chốt Tao Đàn nhé. Tôi đã đặt một tuyến mát ước tính gọn trên bản đồ.',
        },
      }],
    });
  };

  try {
    const recommendationReply = await sendHermesMessage(
      'có công viên nào ổn không?',
      [],
      {
        places: [DESTINATION_A, DESTINATION_B],
        activeOrigin: GPS_ORIGIN,
        placeRegistry: [GPS_ORIGIN, DESTINATION_A, DESTINATION_B],
      },
      {},
    );

    assert.match(recommendationReply, /công viên|Chốt chỗ nào|vẽ tuyến/i);
    assert.doesNotMatch(recommendationReply, /Option|estimated-cool|pick/i);

    const confirmationReply = await sendHermesMessage(
      'chốt chỗ đó',
      [
        { role: 'user', content: 'có công viên nào ổn không?' },
        { role: 'assistant', content: recommendationReply },
      ],
      {
        places: [DESTINATION_A, DESTINATION_B],
        activeOrigin: GPS_ORIGIN,
        placeRegistry: [GPS_ORIGIN, DESTINATION_A, DESTINATION_B],
        routes: [],
      },
      {
        async get_route(args) {
          routeCallbackArgs = args;
          return { routes: [routeFor(DESTINATION_B)], selectedPlace: DESTINATION_B, preference: args.preference };
        },
      },
    );

    assert.equal(routeCallbackArgs.placeName, DESTINATION_B.name);
    assert.match(confirmationReply, /Chốt|tuyến mát ước tính|bản đồ/i);
    assert.doesNotMatch(confirmationReply, /Option 1|estimated-cool route|set/i);
    assert.doesNotMatch(confirmationReply, /\b10\.\d{3,}\s*,\s*106\.\d{3,}\b/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Agent network fallback text is localized and hides raw failure details', async () => {
  const originalFetch = globalThis.fetch;
  const sentinelError = new Error('sentinel raw message https://127.0.0.1:8317/v1/chat/completions Bearer sk-test-secret 10.7769, 106.7009 tool_args {"fromLat":10.1}');
  sentinelError.stack = 'Error: sentinel raw message\n    at internal/agent/file.js:10:2';

  globalThis.fetch = async () => {
    throw sentinelError;
  };

  try {
    const englishReply = await sendHermesMessage(
      'suggest a quiet cafe',
      [],
      { weather: { aqi: 51, temp: 31 }, places: RESTAURANT_RECOMMENDATION_PLACES },
      {},
    );
    assert.match(englishReply, /Agent hit a connection snag|try again/i);
    assert.doesNotMatch(englishReply, /CLIProxy|ngủ quên|lỗi không rõ/i);
    assertNoRawFailureLeak(englishReply);

    const vietnameseReply = await sendHermesMessage(
      'có công viên nào ổn không?',
      [],
      { weather: { aqi: 51, temp: 31 }, places: [DESTINATION_A, DESTINATION_B] },
      {},
    );
    assert.match(vietnameseReply, /Agent bị khựng kết nối|thử nhắn lại/i);
    assert.doesNotMatch(vietnameseReply, /CLIProxy|Failed to fetch|sentinel/i);
    assertNoRawFailureLeak(vietnameseReply);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('executeToolCall get_route dispatches direct App callback with empty context routes', async () => {
  let callCount = 0;
  const callbackRoute = routeFor(DESTINATION_B);

  const result = await executeToolCall(
    'get_route',
    { placeName: DESTINATION_B.name, preference: 'coolest' },
    {
      async get_route(args) {
        callCount += 1;
        assert.equal(args.placeName, DESTINATION_B.name);
        return { routes: [callbackRoute], selectedPlace: DESTINATION_B, preference: args.preference };
      },
    },
    { routes: [] },
  );

  assert.equal(callCount, 1);
  assert.equal(result.ok, true);
  assert.equal(result.source, undefined);
  assert.equal(result.result.routes.length, 1);
  assert.equal(result.result.routes[0].id, callbackRoute.id);
});

test('executeToolCall get_route uses callback result instead of stale context route', async () => {
  let requestedDestination = null;
  const staleRoute = routeFor(DESTINATION_A);
  const freshRoute = routeFor(DESTINATION_B);

  const result = await executeToolCall(
    'get_route',
    { placeName: DESTINATION_B.name, toLat: DESTINATION_B.lat, toLng: DESTINATION_B.lng, preference: 'coolest' },
    {
      async get_route(args) {
        requestedDestination = args.placeName;
        return { routes: [freshRoute], selectedPlace: DESTINATION_B, preference: args.preference };
      },
    },
    { routes: [staleRoute], selectedPlace: DESTINATION_A },
  );

  assert.equal(requestedDestination, DESTINATION_B.name);
  assert.equal(result.ok, true);
  assert.equal(result.result.routes.length, 1);
  assert.equal(result.result.routes[0].destinationId, DESTINATION_B.id);
  assert.notEqual(result.result.routes[0].destinationId, DESTINATION_A.id);
  assert.equal(result.result.routes[0].id, freshRoute.id);
});

test('sendHermesMessage get_route tool call returns useful route reply from callback data', async () => {
  const originalFetch = globalThis.fetch;
  const freshRoute = routeFor(DESTINATION_B);
  const staleRoute = routeFor(DESTINATION_A);
  const toolMessages = [];
  let callbackCount = 0;
  let requestCount = 0;

  globalThis.fetch = async (url, options) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    const body = JSON.parse(options.body);
    requestCount += 1;

    if (requestCount === 1) {
      return jsonResponse({
        choices: [{
          message: {
            content: '',
            tool_calls: [{
              id: 'call-route-tao-dan',
              type: 'function',
              function: {
                name: 'get_route',
                arguments: JSON.stringify({ placeName: DESTINATION_B.name, preference: 'coolest' }),
              },
            }],
          },
        }],
      });
    }

    toolMessages.push(...body.messages.filter((message) => message.role === 'tool'));
    return jsonResponse({
      choices: [{
        message: {
          content: 'Tuyến mát tới Công viên Tao Đàn dài 1.4 km, khoảng 8 phút, độ dễ chịu 81/100.',
        },
      }],
    });
  };

  try {
    const reply = await sendHermesMessage(
      'Tìm đường mát tới Công viên Tao Đàn',
      [],
      { routes: [staleRoute], selectedPlace: DESTINATION_A },
      {
        async get_route(args) {
          callbackCount += 1;
          assert.equal(args.placeName, DESTINATION_B.name);
          return { routes: [freshRoute], selectedPlace: DESTINATION_B, preference: args.preference };
        },
      },
    );

    assert.equal(callbackCount, 1);
    assert.equal(requestCount, 2);
    assert.match(reply, /Công viên Tao Đàn/);
    assert.match(reply, /1\.4 km|8 phút|81\/100/);

    const routeToolResult = JSON.parse(toolMessages[0].content);
    assert.equal(routeToolResult.result.routes.length, 1);
    assert.equal(routeToolResult.result.routes[0].destinationId, DESTINATION_B.id);
    assert.notEqual(routeToolResult.result.routes[0].destinationId, DESTINATION_A.id);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('sendHermesMessage does not synthesize local route replies when CLIProxy is unavailable', async () => {
  const originalFetch = globalThis.fetch;
  let callbackCount = 0;

  globalThis.fetch = async () => {
    throw new Error('Failed to fetch');
  };

  try {
    const reply = await sendHermesMessage(
      'Tìm đường mát tới Công viên Tao Đàn',
      [],
      { places: [DESTINATION_A, DESTINATION_B], routes: [], selectedPlace: null },
      {
        async get_route(args) {
          callbackCount += 1;
          assert.equal(args.placeName, DESTINATION_B.name);
          assert.equal(args.preference, 'coolest');
          return { routes: [routeFor(DESTINATION_B)], selectedPlace: DESTINATION_B, preference: args.preference };
        },
      },
    );

    assert.equal(callbackCount, 0);
    assert.match(reply, /Agent bị khựng kết nối|thử nhắn lại/i);
    assertNoRawFailureLeak(reply);
    assert.doesNotMatch(reply, /Đã tính tuyến|Bản đồ đã cập nhật tuyến này|1\.4 km|8 phút|81\/100/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('direct Vietnamese route request to ĐH Bách Khoa uses active GPS origin and curated destination', async () => {
  const originalFetch = globalThis.fetch;
  const freshRoute = routeFor(HCMUT_DESTINATION);
  let callbackArgs = null;
  let requestCount = 0;
  const toolMessages = [];

  globalThis.fetch = async (url, options) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    const body = JSON.parse(options.body);
    requestCount += 1;

    if (requestCount === 1) {
      const systemPrompt = body.messages.find((message) => message.role === 'system')?.content || '';
      assert.match(systemPrompt, /source=gps/);
      assert.match(systemPrompt, /ĐH Bách Khoa TP\.HCM cơ sở Lý Thường Kiệt/);
      assert.match(systemPrompt, /Detected user language:\s*Vietnamese|Ngôn ngữ user.*Tiếng Việt/i);
      return jsonResponse({
        choices: [{
          message: {
            content: '',
            tool_calls: [{
              id: 'call-route-hcmut',
              type: 'function',
              function: {
                name: 'get_route',
                arguments: JSON.stringify({ placeName: 'ĐH Bách Khoa', preference: 'coolest' }),
              },
            }],
          },
        }],
      });
    }

    toolMessages.push(...body.messages.filter((message) => message.role === 'tool'));
    return jsonResponse({
      choices: [{
        message: {
          content: 'Tuyến tới ĐH Bách Khoa đã sẵn trên bản đồ: một tuyến mát ước tính, gọn và đi được ngay.',
        },
      }],
    });
  };

  try {
    const reply = await sendHermesMessage(
      'chỉ đường tới ĐH Bách Khoa',
      [],
      {
        places: [DESTINATION_A, HCMUT_DESTINATION],
        placeRegistry: [GPS_ORIGIN, HCMUT_DESTINATION],
        activeOrigin: GPS_ORIGIN,
        routes: [],
        selectedPlace: null,
      },
      {
        async get_route(args) {
          callbackArgs = args;
          assert.equal(args.placeName, HCMUT_DESTINATION.name);
          assert.equal(args.fromLat, GPS_ORIGIN.lat);
          assert.equal(args.fromLng, GPS_ORIGIN.lng);
          assert.equal(args.toLat, HCMUT_DESTINATION.lat);
          assert.equal(args.toLng, HCMUT_DESTINATION.lng);
          assert.equal(args.preference, 'coolest');
          return { routes: [freshRoute], selectedPlace: HCMUT_DESTINATION, preference: args.preference };
        },
      },
    );

    assert.ok(callbackArgs);
    assert.equal(requestCount, 2);
    assert.match(reply, /ĐH Bách Khoa|Bách Khoa/);
    assert.doesNotMatch(reply, /Đã tính tuyến|Bản đồ đã cập nhật tuyến này/);
    assert.doesNotMatch(reply, /\b10\.\d{3,}\s*,\s*106\.\d{3,}\b/);
    assert.doesNotMatch(reply, /nhanh.*mát|mát.*nhanh|fastest|coolest|chọn.*tuyến|loại tuyến/i);
    const routeToolResult = JSON.parse(toolMessages[0].content);
    assert.equal(routeToolResult.result.routes.length, 1);
    assert.equal(routeToolResult.result.selectedPlace.id, HCMUT_DESTINATION.id);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('direct English route request to HCMUT keeps visible Agent reply in English while routing from active origin', async () => {
  const originalFetch = globalThis.fetch;
  const freshRoute = routeFor(HCMUT_DESTINATION);
  let callbackArgs = null;
  let requestCount = 0;
  const toolMessages = [];

  globalThis.fetch = async (url, options) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    const body = JSON.parse(options.body);
    requestCount += 1;

    if (requestCount === 1) {
      const systemPrompt = body.messages.find((message) => message.role === 'system')?.content || '';
      assert.match(systemPrompt, /Detected user language:\s*English|Ngôn ngữ user.*English/i);
      assert.match(systemPrompt, /Reply in English|answer in English|trả lời bằng tiếng Anh/i);
      assert.doesNotMatch(systemPrompt, /Trả lời bằng tiếng Việt/);
      assert.match(systemPrompt, /source=gps/);
      assert.match(systemPrompt, /ĐH Bách Khoa TP\.HCM cơ sở Lý Thường Kiệt/);
      return jsonResponse({
        choices: [{
          message: {
            content: '',
            tool_calls: [{
              id: 'call-route-hcmut-en',
              type: 'function',
              function: {
                name: 'get_route',
                arguments: JSON.stringify({ placeName: 'HCMUT', preference: 'coolest' }),
              },
            }],
          },
        }],
      });
    }

    toolMessages.push(...body.messages.filter((message) => message.role === 'tool'));
    return jsonResponse({
      choices: [{
        message: {
          content: 'I have the estimated cool route to HCMUT ready on the map. It uses your current starting point and keeps to one practical route.',
        },
      }],
    });
  };

  try {
    const reply = await sendHermesMessage(
      'directions to HCMUT',
      [],
      {
        places: [DESTINATION_A, HCMUT_DESTINATION],
        placeRegistry: [GPS_ORIGIN, HCMUT_DESTINATION],
        activeOrigin: GPS_ORIGIN,
        routes: [],
        selectedPlace: null,
      },
      {
        async get_route(args) {
          callbackArgs = args;
          assert.equal(args.placeName, HCMUT_DESTINATION.name);
          assert.equal(args.fromLat, GPS_ORIGIN.lat);
          assert.equal(args.fromLng, GPS_ORIGIN.lng);
          assert.equal(args.toLat, HCMUT_DESTINATION.lat);
          assert.equal(args.toLng, HCMUT_DESTINATION.lng);
          assert.equal(args.preference, 'coolest');
          return { routes: [freshRoute], selectedPlace: HCMUT_DESTINATION, preference: args.preference };
        },
      },
    );

    assert.ok(callbackArgs);
    assert.equal(requestCount, 2);
    assert.match(reply, /HCMUT|estimated cool route|current starting point/i);
    assert.doesNotMatch(reply, /Tuyến tới|tuyến mát|Bách Khoa đã sẵn|Đã tính tuyến|Bản đồ đã cập nhật tuyến này/i);
    assert.doesNotMatch(reply, /\b10\.\d{3,}\s*,\s*106\.\d{3,}\b/);
    assert.doesNotMatch(reply, /nhanh.*mát|mát.*nhanh|fastest|coolest|choose.*route|route type/i);
    const routeToolResult = JSON.parse(toolMessages[0].content);
    assert.equal(routeToolResult.result.routes.length, 1);
    assert.equal(routeToolResult.result.selectedPlace.id, HCMUT_DESTINATION.id);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('direct route request falls back to selected/default active origin when GPS is absent', async () => {
  const originalFetch = globalThis.fetch;
  const selectedOrigin = { id: 'manual-origin', name: 'Điểm xuất phát thủ công', source: 'manual', role: 'origin', lat: 10.79001, lng: 106.70123 };
  const freshRoute = routeFor(HCMUT_DESTINATION);
  let callbackArgs = null;
  let requestCount = 0;

  globalThis.fetch = async (url) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    requestCount += 1;
    if (requestCount === 1) {
      return jsonResponse({
        choices: [{
          message: {
            content: '',
            tool_calls: [{
              id: 'call-route-hcmut-manual',
              type: 'function',
              function: {
                name: 'get_route',
                arguments: JSON.stringify({ placeName: 'hcmut' }),
              },
            }],
          },
        }],
      });
    }
    return jsonResponse({
      choices: [{
        message: {
          content: 'ĐH Bách Khoa có tuyến mát ước tính từ điểm xuất phát hiện tại rồi.',
        },
      }],
    });
  };

  try {
    const reply = await sendHermesMessage(
      'tìm đường tới hcmut',
      [],
      {
        places: [HCMUT_DESTINATION],
        activeOrigin: selectedOrigin,
        routes: [],
        selectedPlace: null,
      },
      {
        async get_route(args) {
          callbackArgs = args;
          return { routes: [freshRoute], selectedPlace: HCMUT_DESTINATION, preference: args.preference };
        },
      },
    );

    assert.equal(callbackArgs.fromLat, selectedOrigin.lat);
    assert.equal(callbackArgs.fromLng, selectedOrigin.lng);
    assert.equal(callbackArgs.toLat, HCMUT_DESTINATION.lat);
    assert.equal(callbackArgs.toLng, HCMUT_DESTINATION.lng);
    assert.equal(requestCount, 2);
    assert.match(reply, /ĐH Bách Khoa|Bách Khoa/);
    assert.doesNotMatch(reply, /Đã tính tuyến|Bản đồ đã cập nhật tuyến này/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('get_route tool payload is enriched from active origin and routeable registry destination', async () => {
  let callbackArgs = null;

  const result = await executeToolCall(
    'get_route',
    {
      placeName: 'ĐH Bách Khoa',
      fromLat: 1,
      fromLng: 2,
      toLat: 3,
      toLng: 4,
    },
    {
      async get_route(args) {
        callbackArgs = args;
        return { routes: [routeFor(HCMUT_DESTINATION)], selectedPlace: HCMUT_DESTINATION, preference: args.preference };
      },
    },
    {
      activeOrigin: GPS_ORIGIN,
      placeRegistry: [GPS_ORIGIN, HCMUT_DESTINATION],
      places: [],
      routes: [],
    },
  );

  assert.equal(result.ok, true);
  assert.equal(callbackArgs.placeName, HCMUT_DESTINATION.name);
  assert.equal(callbackArgs.fromLat, GPS_ORIGIN.lat);
  assert.equal(callbackArgs.fromLng, GPS_ORIGIN.lng);
  assert.equal(callbackArgs.toLat, HCMUT_DESTINATION.lat);
  assert.equal(callbackArgs.toLng, HCMUT_DESTINATION.lng);
  assert.equal(callbackArgs.preference, 'coolest');
});

test('get_route tool resolves Metro Thảo Điền to HCMUT route aliases without wrong fallback places', async () => {
  let callbackArgs = null;

  const result = await executeToolCall(
    'get_route',
    { placeName: 'directions from Thao Dien Metro to HCMUT' },
    {
      async get_route(args) {
        callbackArgs = args;
        return { routes: [routeFor(HCMUT_DESTINATION)], selectedPlace: HCMUT_DESTINATION, preference: args.preference };
      },
    },
    {
      activeOrigin: GPS_ORIGIN,
      placeRegistry: [GPS_ORIGIN, RESTAURANT_RECOMMENDATION_PLACES[3], HCMUT_DESTINATION],
      places: RESTAURANT_RECOMMENDATION_PLACES,
      routes: [],
    },
  );

  assert.equal(result.ok, true);
  assert.equal(callbackArgs.placeName, HCMUT_DESTINATION.name);
  assert.equal(callbackArgs.fromLat, 10.8012);
  assert.equal(callbackArgs.fromLng, 106.7406);
  assert.equal(callbackArgs.toLat, HCMUT_DESTINATION.lat);
  assert.equal(callbackArgs.toLng, HCMUT_DESTINATION.lng);
  assert.equal(callbackArgs.preference, 'coolest');
  assert.doesNotMatch(callbackArgs.placeName, /Cục Gạch|Khoa học Tự nhiên/i);
});

test('get_route tool preserves active origin for destination-only Bách Khoa aliases', async () => {
  let callbackArgs = null;

  await executeToolCall(
    'get_route',
    { placeName: 'Đại học Bách Khoa' },
    {
      async get_route(args) {
        callbackArgs = args;
        return { routes: [routeFor(HCMUT_DESTINATION)], selectedPlace: HCMUT_DESTINATION, preference: args.preference };
      },
    },
    {
      activeOrigin: GPS_ORIGIN,
      placeRegistry: [GPS_ORIGIN],
      places: [RESTAURANT_RECOMMENDATION_PLACES[3]],
      routes: [],
    },
  );

  assert.equal(callbackArgs.placeName, HCMUT_DESTINATION.name);
  assert.equal(callbackArgs.fromLat, GPS_ORIGIN.lat);
  assert.equal(callbackArgs.fromLng, GPS_ORIGIN.lng);
  assert.equal(callbackArgs.toLat, HCMUT_DESTINATION.lat);
  assert.equal(callbackArgs.toLng, HCMUT_DESTINATION.lng);
  assert.doesNotMatch(callbackArgs.placeName, /Cục Gạch|Khoa học Tự nhiên/i);
});

test('sendHermesMessage enriches HCMUT aliases before tool callback despite wrong context places', async () => {
  const originalFetch = globalThis.fetch;
  let requestCount = 0;
  let callbackArgs = null;

  globalThis.fetch = async (url) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    requestCount += 1;
    if (requestCount === 1) {
      return jsonResponse({
        choices: [{
          message: {
            content: '',
            tool_calls: [{
              id: 'call-route-wrong-context-hcmut',
              type: 'function',
              function: {
                name: 'get_route',
                arguments: JSON.stringify({ placeName: 'Đại học Bách Khoa', preference: 'coolest' }),
              },
            }],
          },
        }],
      });
    }
    return jsonResponse({
      choices: [{
        message: {
          content: 'ĐH Bách Khoa Lý Thường Kiệt is now selected; one estimated cool route is on the map.',
        },
      }],
    });
  };

  try {
    const reply = await sendHermesMessage(
      'directions to HCMUT',
      [],
      {
        activeOrigin: GPS_ORIGIN,
        placeRegistry: [GPS_ORIGIN],
        places: [
          RESTAURANT_RECOMMENDATION_PLACES[3],
          { id: 'dh-khoa-hoc-tu-nhien-nguyen-van-cu', name: 'ĐH Khoa học Tự nhiên cơ sở Nguyễn Văn Cừ', type: 'university', lat: 10.7627, lng: 106.6824 },
        ],
        routes: [],
      },
      {
        async get_route(args) {
          callbackArgs = args;
          return { routes: [routeFor(HCMUT_DESTINATION)], selectedPlace: HCMUT_DESTINATION, preference: args.preference };
        },
      },
    );

    assert.equal(requestCount, 2);
    assert.equal(callbackArgs.placeName, HCMUT_DESTINATION.name);
    assert.equal(callbackArgs.toLat, HCMUT_DESTINATION.lat);
    assert.equal(callbackArgs.toLng, HCMUT_DESTINATION.lng);
    assert.match(reply, /HCMUT|Bách Khoa|estimated cool route/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Agent route tool schema allows contextual routing without forced preference prompting', () => {
  const getRouteTool = AGENT_TOOLS.find((tool) => tool.function?.name === 'get_route')?.function;
  const navigateTool = AGENT_TOOLS.find((tool) => tool.function?.name === 'navigate_map')?.function;

  assert.ok(getRouteTool);
  assert.ok(navigateTool);
  assert.doesNotMatch(getRouteTool.description, /ask\/choose|ask.*preference|choose.*fastest|nhanh.*mát/i);
  assert.equal(getRouteTool.parameters.required.length, 0);
  assert.equal(navigateTool.parameters.required.length, 0);
  assert.equal(getRouteTool.parameters.properties.preference.enum.includes('fastest'), false);
  assert.equal(navigateTool.parameters.properties.preference.enum.includes('fastest'), false);
  assert.deepEqual(getRouteTool.parameters.properties.preference.enum.includes('coolest'), true);
  assert.deepEqual(getRouteTool.parameters.properties.preference.enum.includes('mát'), true);
});

test('Agent route tools force estimated-cool preference even when fastest is requested', async () => {
  const toolCases = [
    ['get_route', { placeName: DESTINATION_B.name, preference: 'fastest', priority: 'fastest', mode: 'fastest' }],
    ['navigate_map', { placeName: DESTINATION_B.name, lat: DESTINATION_B.lat, lng: DESTINATION_B.lng, preference: 'fastest', priority: 'fastest', mode: 'fastest' }],
  ];

  for (const [toolName, rawArgs] of toolCases) {
    let callbackArgs = null;
    const result = await executeToolCall(
      toolName,
      rawArgs,
      {
        async [toolName](args) {
          callbackArgs = args;
          return { routes: [routeFor(DESTINATION_B)], selectedPlace: DESTINATION_B, preference: args.preference };
        },
      },
      {
        activeOrigin: GPS_ORIGIN,
        places: [DESTINATION_B],
        routes: [],
      },
    );

    assert.equal(result.ok, true);
    assert.equal(callbackArgs.preference, 'coolest');
    assert.notEqual(callbackArgs.preference, 'fastest');
  }
});

test('clear route request with known destination dispatches without asking route type', async () => {
  const originalFetch = globalThis.fetch;
  const freshRoute = routeFor(DESTINATION_B);
  let callbackCount = 0;
  let requestCount = 0;

  globalThis.fetch = async (url) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    requestCount += 1;
    if (requestCount === 1) {
      return jsonResponse({
        choices: [{
          message: {
            content: '',
            tool_calls: [{
              id: 'call-route-tao-dan-clear',
              type: 'function',
              function: {
                name: 'get_route',
                arguments: JSON.stringify({ placeName: DESTINATION_B.name }),
              },
            }],
          },
        }],
      });
    }
    return jsonResponse({
      choices: [{
        message: {
          content: 'Tuyến tới Công viên Tao Đàn đã có trên bản đồ, đi theo tuyến mát ước tính nhé.',
        },
      }],
    });
  };

  try {
    const reply = await sendHermesMessage(
      'Tìm đường tới Công viên Tao Đàn',
      [],
      { places: [DESTINATION_A, DESTINATION_B], routes: [], selectedPlace: null },
      {
        async get_route(args) {
          callbackCount += 1;
          assert.equal(args.placeName, DESTINATION_B.name);
          assert.equal(args.preference, 'coolest');
          return { routes: [freshRoute], selectedPlace: DESTINATION_B, preference: args.preference };
        },
      },
    );

    assert.equal(callbackCount, 1);
    assert.equal(requestCount, 2);
    assert.match(reply, /Công viên Tao Đàn/);
    assert.doesNotMatch(reply, /Đã tính tuyến|Bản đồ đã cập nhật tuyến này/);
    assert.doesNotMatch(reply, /nhanh.*mát|mát.*nhanh|fastest|coolest|chọn.*tuyến|loại tuyến/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('category-only route tool prompt asks for clarification instead of routing first park match', async () => {
  let callbackCount = 0;

  const result = await executeToolCall(
    'get_route',
    { placeName: 'chỉ đường tới công viên', preference: 'coolest' },
    {
      async get_route() {
        callbackCount += 1;
        return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A, preference: 'coolest' };
      },
    },
    {
      activeOrigin: GPS_ORIGIN,
      selectedPlace: DESTINATION_A,
      places: [DESTINATION_A, DESTINATION_B],
      routes: [routeFor(DESTINATION_A)],
    },
  );

  assert.equal(callbackCount, 0);
  assert.equal(result.ok, false);
  assert.equal(result.clarificationNeeded, true);
  assert.match(result.error, /công viên|park|nói rõ|tên/i);
});

test('category-only route prompt through Hermes does not route to arbitrary stale place', async () => {
  const originalFetch = globalThis.fetch;
  let callbackCount = 0;
  let requestCount = 0;

  globalThis.fetch = async (url) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    requestCount += 1;
    if (requestCount === 1) {
      return jsonResponse({
        choices: [{
          message: {
            content: '',
            tool_calls: [{
              id: 'call-route-category-only-park',
              type: 'function',
              function: {
                name: 'get_route',
                arguments: JSON.stringify({ placeName: 'công viên', preference: 'coolest' }),
              },
            }],
          },
        }],
      });
    }

    return jsonResponse({
      choices: [{
        message: {
          content: 'Bạn muốn tới công viên nào? Nói tên như Tao Đàn hoặc Lê Văn Tám, tôi vẽ tuyến mát ước tính cho gọn.',
        },
      }],
    });
  };

  try {
    const reply = await sendHermesMessage(
      'chỉ đường tới công viên',
      [],
      {
        activeOrigin: GPS_ORIGIN,
        selectedPlace: DESTINATION_A,
        places: [DESTINATION_A, DESTINATION_B],
        routes: [routeFor(DESTINATION_A)],
      },
      {
        async get_route() {
          callbackCount += 1;
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A, preference: 'coolest' };
        },
      },
    );

    assert.equal(callbackCount, 0);
    assert.equal(requestCount, 2);
    assert.match(reply, /công viên nào|Tao Đàn|Lê Văn Tám/i);
    assert.doesNotMatch(reply, /Tuyến tới|đã có trên bản đồ|route is on the map/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ambiguous route intent asks one subtle destination follow-up without route execution', async () => {
  const originalFetch = globalThis.fetch;
  let callbackCount = 0;
  let requestCount = 0;

  globalThis.fetch = async (url) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    requestCount += 1;
    return jsonResponse({
      choices: [{
        message: {
          content: 'Bạn muốn tới đâu? Nói tên điểm đến thôi, tôi tính tuyến cho gọn.',
        },
      }],
    });
  };

  try {
    const reply = await sendHermesMessage(
      'Tìm đường giúp tôi',
      [],
      { places: [], routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A },
      {
        async get_route() {
          callbackCount += 1;
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A };
        },
      },
    );

    assert.equal(callbackCount, 0);
    assert.equal(requestCount, 1);
    assert.match(reply, /đi đâu|tới đâu|chỗ nào|điểm đến/i);
    assert.doesNotMatch(reply, /nhanh.*mát|mát.*nhanh|fastest|coolest|chọn.*tuyến|loại tuyến/i);
    assert.equal(reply.split(/[.!?。]/).filter((part) => part.trim()).length <= 2, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('sendHermesMessage includes fixed location and curated HCMC place metadata in Agent context', async () => {
  const originalFetch = globalThis.fetch;
  let systemPrompt = '';

  globalThis.fetch = async (url, options) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    const body = JSON.parse(options.body);
    systemPrompt = body.messages.find((message) => message.role === 'system')?.content || '';
    return jsonResponse({
      choices: [{
        message: {
          content: 'Có dữ liệu HCMC rồi, không cần hỏi vị trí.',
        },
      }],
    });
  };

  try {
    const places = [
      { ...DESTINATION_A, type: 'park', district: 'Quận 1', tags: ['cây xanh', 'đi bộ'], description_vi: 'Công viên nhiều bóng mát.' },
      { ...DESTINATION_B, type: 'park', district: 'Quận 3', tags: ['trung tâm', 'rợp cây'], description_vi: 'Mảng xanh trung tâm.' },
    ];

    const reply = await sendHermesMessage(
      'Tóm tắt ngữ cảnh app hiện tại',
      [],
      {
        places,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
        mapCenter: [106.7009, 10.7769],
      },
      {},
    );

    assert.match(reply, /HCMC|vị trí|dữ liệu/i);
    assert.match(systemPrompt, /10\.7769/);
    assert.match(systemPrompt, /106\.7009/);
    assert.match(systemPrompt, /le-van-tam-park/);
    assert.match(systemPrompt, /tao-dan-park/);
    assert.match(systemPrompt, /Quận 1/);
    assert.match(systemPrompt, /Quận 3/);
    assert.match(systemPrompt, /description_vi|Công viên nhiều bóng mát/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('multi-turn recommendation uses LLM-provided place suggestions without route calls', async () => {
  const originalFetch = globalThis.fetch;
  let callbackCount = 0;

  globalThis.fetch = async (url) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    return jsonResponse({
      choices: [{
        message: {
          content: 'Mình sẽ gợi ý nhẹ, chưa vẽ tuyến nhé:\n1. **Okkio Đinh Tiên Hoàng** — xanh/yên, hợp cà phê sau khi đi dạo.\n2. **The Workshop Coffee** — trong nhà, gần trung tâm và dễ ngồi nghỉ.\nBạn chọn chỗ nào thì nói "đi gợi ý 1", mình mới vẽ tuyến.',
        },
      }],
    });
  };

  const places = [
    { ...DESTINATION_A, type: 'park', district: 'Quận 1', tags: ['cây xanh', 'đi bộ', 'yên'], description_vi: 'Công viên nhiều bóng mát, hợp đi dạo nhẹ.' },
    { ...DESTINATION_B, type: 'park', district: 'Quận 3', tags: ['trung tâm', 'rợp cây'], description_vi: 'Mảng xanh trung tâm.' },
    { id: 'okkio-dinh-tien-hoang', name: 'Okkio Đinh Tiên Hoàng', type: 'cafe', district: 'Quận 3', lat: 10.7868, lng: 106.6960, tags: ['specialty', 'cây xanh', 'yên'], description_vi: 'Không gian nhỏ gần các đường nhiều bóng cây, hợp nghỉ chân sau khi đi bộ.' },
    { id: 'the-workshop', name: 'The Workshop Coffee', type: 'cafe', district: 'Quận 1', lat: 10.7750, lng: 106.7043, tags: ['specialty', 'làm việc', 'trong nhà'], description_vi: 'Cà phê specialty trong nhà, hợp trú nắng và làm việc nhanh ở trung tâm.' },
  ];

  try {
    const reply = await sendHermesMessage(
      'Có cà phê hoặc chỗ đi dạo nhẹ thì càng tốt, đừng xa quá',
      [
        { role: 'user', content: 'Mình muốn chỗ xanh, yên quanh đây' },
        { role: 'assistant', content: 'Bạn muốn nghiêng về cà phê hay công viên?' },
      ],
      {
        places,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
        mapCenter: [106.7009, 10.7769],
      },
      {
        async get_route() {
          callbackCount += 1;
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A };
        },
      },
    );

    assert.equal(callbackCount, 0);
    assert.doesNotMatch(reply, /10\.7769\s*,\s*106\.7009/);
    assert.match(reply, /1\.\s+\*\*.+\*\*/);
    assert.match(reply, /2\.\s+\*\*.+\*\*/);
    assert.match(reply, /Okkio Đinh Tiên Hoàng|The Workshop Coffee|Công viên/);
    assert.match(reply, /xanh|mát|yên|cà phê|đi dạo/i);
    assert.match(reply, /mới vẽ tuyến/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('LLM food recommendation hides raw coordinates before confirmation', async () => {
  const originalFetch = globalThis.fetch;
  let routeCallbackCount = 0;
  let navigateCallbackCount = 0;
  let searchCallbackCount = 0;
  let requestCount = 0;

  globalThis.fetch = async (url) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    requestCount += 1;
    if (requestCount === 1) {
      return jsonResponse({
        choices: [{
          message: {
            content: '',
            tool_calls: [{
              id: 'call-search-restaurants',
              type: 'function',
              function: {
                name: 'search_places',
                arguments: JSON.stringify({ category: 'restaurant', radius: 2600 }),
              },
            }],
          },
        }],
      });
    }
    return jsonResponse({
      choices: [{
        message: {
          content: 'Có vài chỗ ăn mát để bạn cân nhắc, chưa vẽ tuyến:\n1. **Quán Bụi Original** — món Việt, có máy lạnh.\n2. **Propaganda Vietnamese Bistro** — trong nhà, hợp tránh nắng.\nNếu ưng chỗ nào thì nhắn "đi gợi ý 1", mình mới vẽ tuyến.',
        },
      }],
    });
  };

  const places = RESTAURANT_RECOMMENDATION_PLACES;

  try {
    const reply = await sendHermesMessage(
      'đói và có chỗ nào mát ăn ko',
      [],
      {
        places,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
      },
      {
        async search_places(args) {
          searchCallbackCount += 1;
          assert.equal(args.category, 'restaurant');
          return { ok: true, places };
        },
        async get_route() {
          routeCallbackCount += 1;
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A };
        },
        async navigate_map() {
          navigateCallbackCount += 1;
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A };
        },
      },
    );

    assert.equal(searchCallbackCount, 1);
    assert.equal(routeCallbackCount, 0);
    assert.equal(navigateCallbackCount, 0);
    assert.doesNotMatch(reply, /\b10\.\d+\s*,\s*106\.\d+\b/);
    assert.doesNotMatch(reply, /Tính từ vị trí cố định|vị trí cố định/i);
    assert.doesNotMatch(reply, /Nghe bạn đang đói và muốn chỗ ăn ngồi mát\/dễ chịu/i);
    assert.doesNotMatch(reply, /Đường Phạm Ngọc Thạch/);
    assert.match(reply, /Quán Bụi Original|Propaganda Vietnamese Bistro|Cục Gạch Quán/);
    assert.match(reply, /đói|ăn|đồ ăn|món|máy lạnh|trong nhà|mát|tránh nắng|sân vườn/i);
    assert.match(reply, /mới vẽ tuyến/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('recommendation prompt with CLIProxy unavailable returns honest failure without canned list', async () => {
  const originalFetch = globalThis.fetch;
  let routeCallbackCount = 0;
  let navigateCallbackCount = 0;

  globalThis.fetch = async () => {
    throw new Error('Failed to fetch');
  };

  try {
    const reply = await sendHermesMessage(
      'ở gần t có nhà hàng nào ko',
      [],
      {
        places: RESTAURANT_RECOMMENDATION_PLACES,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
      },
      {
        async get_route() {
          routeCallbackCount += 1;
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A };
        },
        async navigate_map() {
          navigateCallbackCount += 1;
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A };
        },
      },
    );

    assert.equal(routeCallbackCount, 0);
    assert.equal(navigateCallbackCount, 0);
    assert.match(reply, /Agent bị khựng kết nối|thử nhắn lại/i);
    assertNoRawFailureLeak(reply);
    assert.doesNotMatch(reply, /Quán Bụi Original|Propaganda Vietnamese Bistro|Cục Gạch Quán/);
    assert.doesNotMatch(reply, /Đường Phạm Ngọc Thạch/);
    assert.doesNotMatch(reply, /1\.\s+\*\*.+\*\*/);
    assert.doesNotMatch(reply, /\b10\.\d+\s*,\s*106\.\d+\b/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('park recommendation prompt searches parks and does not route before confirmation', async () => {
  const originalFetch = globalThis.fetch;
  let requestCount = 0;
  let searchCallbackCount = 0;
  let routeCallbackCount = 0;
  let navigateCallbackCount = 0;

  const places = [
    { ...DESTINATION_A, type: 'park', district: 'Quận 1', tags: ['cây xanh', 'chạy bộ'], description_vi: 'Công viên nhiều cây ở rìa trung tâm.' },
    { ...DESTINATION_B, type: 'park', district: 'Quận 1', tags: ['trung tâm', 'đi bộ'], description_vi: 'Mảng xanh trung tâm, hợp đi dạo.' },
  ];

  globalThis.fetch = async (url) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    requestCount += 1;
    if (requestCount === 1) {
      return jsonResponse({
        choices: [{
          message: {
            content: '',
            tool_calls: [{
              id: 'call-search-parks',
              type: 'function',
              function: {
                name: 'search_places',
                arguments: JSON.stringify({ category: 'park', radius: 2600 }),
              },
            }],
          },
        }],
      });
    }

    return jsonResponse({
      choices: [{
        message: {
          content: 'Có 2 công viên ổn quanh khu bạn, mình chưa vẽ tuyến nhé:\n1. **Công viên Lê Văn Tám** — nhiều cây, hợp đi dạo nhẹ.\n2. **Công viên Tao Đàn** — trung tâm, dễ ghé nhanh.\nChốt chỗ nào thì nhắn "đi Tao Đàn" hoặc "đi Lê Văn Tám".',
        },
      }],
    });
  };

  try {
    const reply = await sendHermesMessage(
      'có công viên nào ổn không?',
      [],
      {
        places,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
      },
      {
        async search_places(args) {
          searchCallbackCount += 1;
          assert.equal(args.category, 'park');
          return { ok: true, places };
        },
        async get_route() {
          routeCallbackCount += 1;
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A };
        },
        async navigate_map() {
          navigateCallbackCount += 1;
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A };
        },
      },
    );

    assert.equal(requestCount, 2);
    assert.equal(searchCallbackCount, 1);
    assert.equal(routeCallbackCount, 0);
    assert.equal(navigateCallbackCount, 0);
    assert.match(reply, /Công viên Lê Văn Tám|Công viên Tao Đàn/);
    assert.match(reply, /chưa vẽ tuyến|chốt|đi Tao Đàn|đi Lê Văn Tám/i);
    assert.doesNotMatch(reply, /Bản đồ đã cập nhật tuyến này/);
    assert.doesNotMatch(reply, /\b10\.\d+\s*,\s*106\.\d+\b/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('normal nearby restaurant query can return LLM-provided suggestions through search tool flow', async () => {
  const originalFetch = globalThis.fetch;
  let requestCount = 0;
  let searchCallbackCount = 0;
  let routeCallbackCount = 0;

  globalThis.fetch = async (url) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    requestCount += 1;
    if (requestCount === 1) {
      return jsonResponse({
        choices: [{
          message: {
            content: '',
            tool_calls: [{
              id: 'call-search-nearby-restaurants',
              type: 'function',
              function: {
                name: 'search_places',
                arguments: JSON.stringify({ category: 'restaurant', radius: 2600 }),
              },
            }],
          },
        }],
      });
    }

    return jsonResponse({
      choices: [{
        message: {
          content: 'Có vài nhà hàng gần bạn, mình chưa vẽ tuyến nhé:\n1. **Quán Bụi Original** — món Việt dễ chọn.\n2. **Propaganda Vietnamese Bistro** — trong nhà, gần trung tâm.\nBạn thích chỗ nào thì nhắn "đi gợi ý 1".',
        },
      }],
    });
  };

  try {
    const reply = await sendHermesMessage(
      'ở gần t có nhà hàng nào ko',
      [],
      {
        places: RESTAURANT_RECOMMENDATION_PLACES,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
      },
      {
        async search_places(args) {
          searchCallbackCount += 1;
          assert.equal(args.category, 'restaurant');
          return { ok: true, places: RESTAURANT_RECOMMENDATION_PLACES };
        },
        async get_route() {
          routeCallbackCount += 1;
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A };
        },
      },
    );

    assert.equal(requestCount, 2);
    assert.equal(searchCallbackCount, 1);
    assert.equal(routeCallbackCount, 0);
    assert.match(reply, /Quán Bụi Original|Propaganda Vietnamese Bistro/);
    assert.match(reply, /nhà hàng/i);
    assert.doesNotMatch(reply, /\b10\.\d+\s*,\s*106\.\d+\b/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('confirmation of nearby restaurant recommendation routes selected restaurant', async () => {
  const originalFetch = globalThis.fetch;
  let callbackArgs = null;
  let requestCount = 0;

  try {
    const selectedPlace = RESTAURANT_RECOMMENDATION_PLACES.find((place) => place.name === 'Quán Bụi Original');
    assert.ok(selectedPlace);
    const recommendation = `Gợi ý nhà hàng gần bạn:\n1. **${selectedPlace.name}** — món Việt, dễ ghé.\n2. **Propaganda Vietnamese Bistro** — trong nhà, gần trung tâm.\nNhắn "đi gợi ý 1" nếu muốn mình vẽ tuyến.`;

    globalThis.fetch = async (url, options) => {
      assert.equal(String(url).includes('/v1/chat/completions'), true);
      const body = JSON.parse(options.body);
      requestCount += 1;
      if (requestCount === 1) {
        assert.equal(body.messages.some((message) => String(message.content || '').includes(recommendation)), true);
        return jsonResponse({
          choices: [{
            message: {
              content: '',
              tool_calls: [{
                id: 'call-route-restaurant-confirmation',
                type: 'function',
                function: {
                  name: 'get_route',
                  arguments: JSON.stringify({ placeName: selectedPlace.name, preference: 'coolest' }),
                },
              }],
            },
          }],
        });
      }
      return jsonResponse({
        choices: [{
          message: {
            content: `Ok, ${selectedPlace.name} đã có tuyến mát ước tính trên bản đồ.`,
          },
        }],
      });
    };

    const reply = await sendHermesMessage(
      'đi gợi ý 1',
      [
        { role: 'user', content: 'ở gần t có nhà hàng nào ko' },
        { role: 'assistant', content: recommendation },
      ],
      {
        places: RESTAURANT_RECOMMENDATION_PLACES,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
      },
      {
        async get_route(args) {
          callbackArgs = args;
          assert.equal(args.placeName, selectedPlace.name);
          assert.equal(args.fromLat, 10.7769);
          assert.equal(args.fromLng, 106.7009);
          assert.equal(args.toLat, selectedPlace.lat);
          assert.equal(args.toLng, selectedPlace.lng);
          assert.equal(args.preference, 'coolest');
          return { routes: [routeFor(selectedPlace)], selectedPlace, preference: args.preference };
        },
      },
    );

    assert.ok(callbackArgs);
    assert.equal(requestCount, 2);
    assert.match(reply, new RegExp(selectedPlace.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.doesNotMatch(reply, /Đã tính tuyến|Đã chốt|Bản đồ đã cập nhật tuyến này/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('LLM recommendation reply sanitizes raw coordinates from visible output', async () => {
  const originalFetch = globalThis.fetch;
  let routeCallbackCount = 0;

  globalThis.fetch = async (url) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    return jsonResponse({
      choices: [{
        message: {
          content: 'Quanh vị trí hiện tại có **Quán Bụi Original** (10.7839, 106.6907) khá hợp để ăn mát, có máy lạnh/trong nhà. Nếu muốn đi thì nhắn "đi gợi ý 1".',
        },
      }],
    });
  };

  const places = [
    { id: 'quan-bui-original', name: 'Quán Bụi Original', type: 'restaurant', district: 'Quận 3', lat: 10.7839, lng: 106.6907, tags: ['cơm Việt', 'máy lạnh'], description_vi: 'Món Việt dễ chọn trong khu nhiều cây, phù hợp ghé ăn rồi đi tiếp qua các tuyến rợp bóng.' },
    { id: 'propaganda-saigon', name: 'Propaganda Vietnamese Bistro', type: 'restaurant', district: 'Quận 1', lat: 10.7831, lng: 106.6994, tags: ['món Việt', 'trong nhà'], description_vi: 'Quán món Việt gần Nhà thờ Đức Bà, hợp ăn trưa tránh nắng.' },
    { id: 'the-workshop', name: 'The Workshop Coffee', type: 'cafe', district: 'Quận 1', lat: 10.7750, lng: 106.7043, tags: ['specialty', 'trong nhà'], description_vi: 'Cà phê specialty trong nhà, hợp trú nắng ở trung tâm.' },
  ];

  try {
    const reply = await sendHermesMessage(
      'gợi ý chỗ ăn mát gần đây',
      [],
      {
        places,
        userLocation: {
          lat: 10.7769,
          lng: 106.7009,
          label: 'Bạn đang ở quanh Quận 1, Sài Gòn (10.7769,106.7009)',
        },
      },
      {
        async get_route() {
          routeCallbackCount += 1;
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A };
        },
      },
    );

    assert.equal(routeCallbackCount, 0);
    assert.doesNotMatch(reply, /\b10\.7839\s*,\s*106\.6907\b/);
    assert.doesNotMatch(reply, /\b10\.7769\s*,\s*106\.7009\b/);
    assert.doesNotMatch(reply, /\(10\.7769,106\.7009\)/);
    assert.doesNotMatch(reply, /Tính từ vị trí cố định|vị trí cố định/i);
    assert.match(reply, /quanh vị trí hiện tại|khu trung tâm|khu bạn/i);
    assert.match(reply, /ăn|mát|trong nhà|tránh nắng|máy lạnh/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('too-vague recommendation prompt asks a friendly clarification without routing', async () => {
  const originalFetch = globalThis.fetch;
  let routeCallbackCount = 0;

  globalThis.fetch = async (url) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    return jsonResponse({
      choices: [{
        message: {
          content: 'Bạn muốn ưu tiên ăn, cà phê, đi dạo xanh mát hay chỗ trong nhà mát hơn?',
        },
      }],
    });
  };

  const places = [
    { ...DESTINATION_A, type: 'park', district: 'Quận 1', tags: ['cây xanh'], description_vi: 'Công viên nhiều bóng mát.' },
    { ...DESTINATION_B, type: 'park', district: 'Quận 3', tags: ['trung tâm'], description_vi: 'Mảng xanh trung tâm.' },
    { id: 'the-workshop', name: 'The Workshop Coffee', type: 'cafe', district: 'Quận 1', lat: 10.7750, lng: 106.7043, tags: ['trong nhà'], description_vi: 'Cà phê trong nhà.' },
  ];

  try {
    const reply = await sendHermesMessage(
      'gợi ý cho mình đi',
      [],
      {
        places,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
      },
      {
        async get_route() {
          routeCallbackCount += 1;
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A };
        },
      },
    );

    assert.equal(routeCallbackCount, 0);
    assert.match(reply, /muốn|ưu tiên|nghiêng/i);
    assert.match(reply, /ăn|cà phê|đi dạo|trong nhà|mát/i);
    assert.doesNotMatch(reply, /1\.\s+\*\*.+\*\*/);
    assert.equal(reply.split(/[.!?。]/).filter((part) => part.trim()).length <= 2, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('confirmation of Agent recommendation routes from fixed origin to selected suggestion', async () => {
  const originalFetch = globalThis.fetch;
  let callbackArgs = null;
  let requestCount = 0;

  const places = [
    { ...DESTINATION_A, type: 'park', district: 'Quận 1', tags: ['cây xanh', 'đi bộ', 'yên'], description_vi: 'Công viên nhiều bóng mát, hợp đi dạo nhẹ.' },
    { ...DESTINATION_B, type: 'park', district: 'Quận 3', tags: ['trung tâm', 'rợp cây'], description_vi: 'Mảng xanh trung tâm.' },
    { id: 'okkio-dinh-tien-hoang', name: 'Okkio Đinh Tiên Hoàng', type: 'cafe', district: 'Quận 3', lat: 10.7868, lng: 106.6960, tags: ['specialty', 'cây xanh', 'yên'], description_vi: 'Không gian nhỏ gần các đường nhiều bóng cây, hợp nghỉ chân sau khi đi bộ.' },
  ];

  try {
    const selectedPlace = places.find((place) => place.name === 'Okkio Đinh Tiên Hoàng');
    assert.ok(selectedPlace);
    const recommendation = `Gợi ý xanh/yên gần bạn:\n1. **${selectedPlace.name}** — cà phê yên, hợp nghỉ chân.\n2. **Công viên Lê Văn Tám** — nhiều cây, dễ đi dạo.\nNhắn "đi gợi ý 1" nếu muốn mình vẽ tuyến.`;

    globalThis.fetch = async (url) => {
      assert.equal(String(url).includes('/v1/chat/completions'), true);
      requestCount += 1;
      if (requestCount === 1) {
        return jsonResponse({
          choices: [{
            message: {
              content: '',
              tool_calls: [{
                id: 'call-route-okkio-confirmation',
                type: 'function',
                function: {
                  name: 'get_route',
                  arguments: JSON.stringify({ placeName: selectedPlace.name, preference: 'coolest' }),
                },
              }],
            },
          }],
        });
      }
      return jsonResponse({
        choices: [{
          message: {
            content: `${selectedPlace.name} đã được chốt qua Agent chat; tuyến mát ước tính đang hiện trên bản đồ.`,
          },
        }],
      });
    };

    const reply = await sendHermesMessage(
      'đi gợi ý 1',
      [
        { role: 'user', content: 'Gợi ý chỗ xanh yên gần tôi để đi bộ nhẹ' },
        { role: 'assistant', content: recommendation },
      ],
      {
        places,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
      },
      {
        async get_route(args) {
          callbackArgs = args;
          assert.equal(args.placeName, selectedPlace.name);
          assert.equal(args.fromLat, 10.7769);
          assert.equal(args.fromLng, 106.7009);
          assert.equal(args.toLat, selectedPlace.lat);
          assert.equal(args.toLng, selectedPlace.lng);
          assert.equal(args.preference, 'coolest');
          return { routes: [routeFor(selectedPlace)], selectedPlace, preference: args.preference };
        },
      },
    );

    assert.ok(callbackArgs);
    assert.equal(requestCount, 2);
    assert.match(reply, new RegExp(selectedPlace.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.doesNotMatch(reply, /Đã tính tuyến|Đã chốt|Bản đồ đã cập nhật tuyến này/);
    assert.match(reply, /mát/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('park confirmation by name routes Tao Đàn even when it is not the first suggestion', async () => {
  const originalFetch = globalThis.fetch;
  let callbackArgs = null;
  let requestCount = 0;

  const places = [
    { ...DESTINATION_A, type: 'park', district: 'Quận 1', tags: ['cây xanh', 'chạy bộ'], description_vi: 'Công viên nhiều cây ở rìa trung tâm.' },
    { ...DESTINATION_B, type: 'park', district: 'Quận 1', tags: ['trung tâm', 'đi bộ'], description_vi: 'Mảng xanh trung tâm, hợp đi dạo.' },
  ];

  try {
    const recommendation = `Có 2 công viên ổn quanh khu bạn, mình chưa vẽ tuyến nhé:
1. **Công viên Lê Văn Tám** — nhiều cây, hợp đi dạo nhẹ.
2. **Công viên Tao Đàn** — trung tâm, dễ ghé nhanh.
Chốt chỗ nào thì nhắn "đi Tao Đàn" hoặc "đi Lê Văn Tám".`;

    globalThis.fetch = async (url) => {
      assert.equal(String(url).includes('/v1/chat/completions'), true);
      requestCount += 1;
      if (requestCount === 1) {
        return jsonResponse({
          choices: [{
            message: {
              content: '',
              tool_calls: [{
                id: 'call-route-tao-dan-confirmation',
                type: 'function',
                function: {
                  name: 'get_route',
                  arguments: JSON.stringify({ placeName: DESTINATION_B.name, preference: 'coolest' }),
                },
              }],
            },
          }],
        });
      }
      return jsonResponse({
        choices: [{
          message: {
            content: 'Công viên Tao Đàn đã có tuyến mát ước tính trên bản đồ.',
          },
        }],
      });
    };

    const reply = await sendHermesMessage(
      'chốt Tao Đàn',
      [
        { role: 'user', content: 'có công viên nào ổn không?' },
        { role: 'assistant', content: recommendation },
      ],
      {
        places,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
      },
      {
        async get_route(args) {
          callbackArgs = args;
          assert.equal(args.placeName, DESTINATION_B.name);
          assert.equal(args.fromLat, 10.7769);
          assert.equal(args.fromLng, 106.7009);
          assert.equal(args.toLat, DESTINATION_B.lat);
          assert.equal(args.toLng, DESTINATION_B.lng);
          return { routes: [routeFor(DESTINATION_B)], selectedPlace: DESTINATION_B, preference: 'coolest' };
        },
      },
    );

    assert.ok(callbackArgs);
    assert.equal(requestCount, 2);
    assert.match(reply, /Công viên Tao Đàn/);
    assert.doesNotMatch(reply, /Công viên Lê Văn Tám/);
    assert.doesNotMatch(reply, /Đã tính tuyến|Đã chốt|Bản đồ đã cập nhật tuyến này/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('park confirmation with đi plus short park name routes Lê Văn Tám', async () => {
  const originalFetch = globalThis.fetch;
  let callbackArgs = null;
  let requestCount = 0;

  const places = [
    { ...DESTINATION_A, type: 'park', district: 'Quận 1', tags: ['cây xanh', 'chạy bộ'], description_vi: 'Công viên nhiều cây ở rìa trung tâm.' },
    { ...DESTINATION_B, type: 'park', district: 'Quận 1', tags: ['trung tâm', 'đi bộ'], description_vi: 'Mảng xanh trung tâm, hợp đi dạo.' },
  ];

  try {
    const recommendation = `Gợi ý công viên:
1. **Công viên Tao Đàn** — trung tâm.
2. **Công viên Lê Văn Tám** — nhiều cây, yên hơn.
Bạn chốt rồi mình mới vẽ tuyến.`;

    globalThis.fetch = async (url) => {
      assert.equal(String(url).includes('/v1/chat/completions'), true);
      requestCount += 1;
      if (requestCount === 1) {
        return jsonResponse({
          choices: [{
            message: {
              content: '',
              tool_calls: [{
                id: 'call-route-le-van-tam-confirmation',
                type: 'function',
                function: {
                  name: 'get_route',
                  arguments: JSON.stringify({ placeName: DESTINATION_A.name, preference: 'coolest' }),
                },
              }],
            },
          }],
        });
      }
      return jsonResponse({
        choices: [{
          message: {
            content: 'Công viên Lê Văn Tám đã có tuyến mát ước tính trên bản đồ.',
          },
        }],
      });
    };

    const reply = await sendHermesMessage(
      'đi Lê Văn Tám',
      [
        { role: 'user', content: 'có công viên nào ổn không?' },
        { role: 'assistant', content: recommendation },
      ],
      {
        places,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
      },
      {
        async get_route(args) {
          callbackArgs = args;
          assert.equal(args.placeName, DESTINATION_A.name);
          assert.equal(args.fromLat, 10.7769);
          assert.equal(args.fromLng, 106.7009);
          assert.equal(args.toLat, DESTINATION_A.lat);
          assert.equal(args.toLng, DESTINATION_A.lng);
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A, preference: 'coolest' };
        },
      },
    );

    assert.ok(callbackArgs);
    assert.equal(requestCount, 2);
    assert.match(reply, /Công viên Lê Văn Tám/);
    assert.doesNotMatch(reply, /Công viên Tao Đàn/);
    assert.doesNotMatch(reply, /Đã tính tuyến|Đã chốt|Bản đồ đã cập nhật tuyến này/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('park confirmation reply uses practical route label when service returns fastest only', async () => {
  const originalFetch = globalThis.fetch;
  let requestCount = 0;

  const practicalRoute = {
    ...routeFor(DESTINATION_B),
    id: 'fastest',
    label: 'Tuyến nhanh nhất',
    preference: 'fastest',
    comfortLabel: 'Tuyến thực tế',
  };

  try {
    const recommendation = `Gợi ý công viên:
1. **Công viên Tao Đàn** — gần, đi thực tế nhất.
Bạn chốt rồi mình mới vẽ tuyến.`;

    globalThis.fetch = async (url) => {
      assert.equal(String(url).includes('/v1/chat/completions'), true);
      requestCount += 1;
      if (requestCount === 1) {
        return jsonResponse({
          choices: [{
            message: {
              content: '',
              tool_calls: [{
                id: 'call-route-practical-park',
                type: 'function',
                function: {
                  name: 'get_route',
                  arguments: JSON.stringify({ placeName: DESTINATION_B.name, preference: 'coolest' }),
                },
              }],
            },
          }],
        });
      }
      return jsonResponse({
        choices: [{
          message: {
            content: 'Công viên Tao Đàn dùng tuyến thực tế nhất hiện có; bản đồ đã có một route gọn, không bịa thêm tuyến riêng.',
          },
        }],
      });
    };

    const reply = await sendHermesMessage(
      'đi Tao Đàn',
      [
        { role: 'user', content: 'có công viên nào ổn không?' },
        { role: 'assistant', content: recommendation },
      ],
      {
        places: [{ ...DESTINATION_B, type: 'park', district: 'Quận 1', tags: ['trung tâm', 'đi bộ'], description_vi: 'Mảng xanh trung tâm.' }],
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
      },
      {
        async get_route(args) {
          assert.equal(args.placeName, DESTINATION_B.name);
          return { routes: [practicalRoute], selectedPlace: DESTINATION_B, preference: 'fastest' };
        },
      },
    );

    assert.equal(requestCount, 2);
    assert.match(reply, /Công viên Tao Đàn/);
    assert.match(reply, /tuyến nhanh|thực tế|nhanh nhất/i);
    assert.doesNotMatch(reply, /Đã tính tuyến|Đã chốt|Bản đồ đã cập nhật tuyến này/);
    assert.doesNotMatch(reply, /tuyến mát|mát tới/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('follow-up preference mentioning đi dạo does not confirm or draw a route', async () => {
  const originalFetch = globalThis.fetch;
  let callbackCount = 0;
  let requestCount = 0;

  globalThis.fetch = async (url) => {
    assert.equal(String(url).includes('/v1/chat/completions'), true);
    requestCount += 1;
    return jsonResponse({
      choices: [{
        message: {
          content: requestCount === 1
            ? 'Gợi ý ban đầu:\n1. **Công viên Lê Văn Tám** — xanh, yên.\n2. **Công viên Tao Đàn** — trung tâm, rợp cây.\nBạn chọn thì mình mới vẽ tuyến.'
            : 'Nếu thêm cà phê/đi dạo nhẹ thì cân nhắc:\n1. **Okkio Đinh Tiên Hoàng** — cà phê yên, gần khu trung tâm.\n2. **Công viên Lê Văn Tám** — đi dạo nhẹ, nhiều cây.\nMình chưa vẽ tuyến cho tới khi bạn chốt.',
        },
      }],
    });
  };

  const places = [
    { ...DESTINATION_A, type: 'park', district: 'Quận 1', tags: ['cây xanh', 'đi bộ', 'yên'], description_vi: 'Công viên nhiều bóng mát, hợp đi dạo nhẹ.' },
    { ...DESTINATION_B, type: 'park', district: 'Quận 3', tags: ['trung tâm', 'rợp cây'], description_vi: 'Mảng xanh trung tâm.' },
    { id: 'okkio-dinh-tien-hoang', name: 'Okkio Đinh Tiên Hoàng', type: 'cafe', district: 'Quận 3', lat: 10.7868, lng: 106.6960, tags: ['specialty', 'cây xanh', 'yên'], description_vi: 'Không gian nhỏ gần các đường nhiều bóng cây, hợp nghỉ chân sau khi đi bộ.' },
  ];

  try {
    const firstRecommendation = await sendHermesMessage(
      'Mình muốn chỗ xanh, yên quanh đây',
      [],
      {
        places,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
      },
      {},
    );

    const followUp = await sendHermesMessage(
      'Có cà phê hoặc đi dạo nhẹ, đừng xa quá',
      [
        { role: 'user', content: 'Mình muốn chỗ xanh, yên quanh đây' },
        { role: 'assistant', content: firstRecommendation },
      ],
      {
        places,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
      },
      {
        async get_route() {
          callbackCount += 1;
          return { routes: [routeFor(DESTINATION_A)], selectedPlace: DESTINATION_A };
        },
      },
    );

    assert.equal(callbackCount, 0);
    assert.match(followUp, /1\.\s+\*\*.+\*\*/);
    assert.match(followUp, /2\.\s+\*\*.+\*\*/);
    assert.doesNotMatch(followUp, /Bản đồ đã cập nhật tuyến này/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
