import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENT_TOOLS, executeToolCall, sendHermesMessage } from './hermesAgent.js';
import { normalizeRouteText } from './routeContract.js';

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

test('sendHermesMessage falls back to local get_route dispatch when CLIProxy is unavailable', async () => {
  const originalFetch = globalThis.fetch;
  const freshRoute = routeFor(DESTINATION_B);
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
          return { routes: [freshRoute], selectedPlace: DESTINATION_B, preference: args.preference };
        },
      },
    );

    assert.equal(callbackCount, 1);
    assert.match(reply, /Công viên Tao Đàn/);
    assert.match(reply, /1\.4 km|8 phút|81\/100/);
    assert.doesNotMatch(reply, /CLIProxy đang ngủ quên/);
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
  assert.deepEqual(getRouteTool.parameters.properties.preference.enum.includes('coolest'), true);
  assert.deepEqual(getRouteTool.parameters.properties.preference.enum.includes('mát'), true);
});

test('clear route request with known destination dispatches without asking route type', async () => {
  const originalFetch = globalThis.fetch;
  const freshRoute = routeFor(DESTINATION_B);
  let callbackCount = 0;

  globalThis.fetch = async () => {
    throw new Error('CLIProxy should not be needed for deterministic clear route dispatch');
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
          assert.equal(args.preference, 'fastest');
          return { routes: [freshRoute], selectedPlace: DESTINATION_B, preference: args.preference };
        },
      },
    );

    assert.equal(callbackCount, 1);
    assert.match(reply, /Công viên Tao Đàn/);
    assert.doesNotMatch(reply, /nhanh.*mát|mát.*nhanh|fastest|coolest|chọn.*tuyến|loại tuyến/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ambiguous route intent asks one subtle destination follow-up without route execution', async () => {
  const originalFetch = globalThis.fetch;
  let callbackCount = 0;

  globalThis.fetch = async () => {
    throw new Error('CLIProxy unavailable');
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

test('multi-turn recommendation uses fixed location and curated place context without route calls', async () => {
  const originalFetch = globalThis.fetch;
  let callbackCount = 0;

  globalThis.fetch = async () => {
    throw new Error('CLIProxy should not be needed for deterministic recommendation flow');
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

test('hungry cool-place recommendation prefers comfortable food and hides raw coordinates before confirmation', async () => {
  const originalFetch = globalThis.fetch;
  let routeCallbackCount = 0;
  let navigateCallbackCount = 0;

  globalThis.fetch = async () => {
    throw new Error('CLIProxy should not be needed for deterministic food recommendation');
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

test('plain nearby restaurant query avoids hungry cool canned wording and waits for confirmation', async () => {
  const originalFetch = globalThis.fetch;
  let routeCallbackCount = 0;
  let navigateCallbackCount = 0;

  globalThis.fetch = async () => {
    throw new Error('CLIProxy should not be needed for deterministic restaurant recommendation');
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

    const normalizedReply = normalizeRouteText(reply);
    assert.equal(routeCallbackCount, 0);
    assert.equal(navigateCallbackCount, 0);
    assert.match(reply, /nhà hàng/i);
    assert.match(reply, /Quán Bụi Original|Propaganda Vietnamese Bistro|Cục Gạch Quán/);
    assert.doesNotMatch(reply, /Đường Phạm Ngọc Thạch/);
    assert.doesNotMatch(reply, /\b10\.\d+\s*,\s*106\.\d+\b/);
    assert.doesNotMatch(normalizedReply, /nghe ban dang doi|ngoi mat\/de chiu|ngoi mat|de chiu|(?:^|\s)doi(?:\s|$)|(?:^|\s)xanh(?:\s|$)|(?:^|\s)mat(?:\s|$)/);
    assert.match(reply, /mới vẽ tuyến/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('confirmation of nearby restaurant recommendation routes selected restaurant', async () => {
  const originalFetch = globalThis.fetch;
  let callbackArgs = null;

  globalThis.fetch = async () => {
    throw new Error('CLIProxy should not be needed for deterministic restaurant confirmation');
  };

  try {
    const recommendation = await sendHermesMessage(
      'ở gần t có nhà hàng nào ko',
      [],
      {
        places: RESTAURANT_RECOMMENDATION_PLACES,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
      },
      {},
    );
    const selectedName = recommendation.match(/1\.\s+\*\*([^*]+)\*\*/)?.[1];
    const selectedPlace = RESTAURANT_RECOMMENDATION_PLACES.find((place) => place.name === selectedName);
    assert.ok(selectedPlace);
    assert.equal(selectedPlace.type, 'restaurant');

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
    assert.match(reply, new RegExp(selectedPlace.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.match(reply, /Bản đồ đã cập nhật tuyến này/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('recommendation reply sanitizes coordinate-bearing userLocation labels', async () => {
  const originalFetch = globalThis.fetch;
  let routeCallbackCount = 0;

  globalThis.fetch = async () => {
    throw new Error('CLIProxy should not be needed for deterministic recommendation');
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

  globalThis.fetch = async () => {
    throw new Error('CLIProxy should not be needed for deterministic clarification');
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

  globalThis.fetch = async () => {
    throw new Error('CLIProxy should not be needed for deterministic confirmation flow');
  };

  const places = [
    { ...DESTINATION_A, type: 'park', district: 'Quận 1', tags: ['cây xanh', 'đi bộ', 'yên'], description_vi: 'Công viên nhiều bóng mát, hợp đi dạo nhẹ.' },
    { ...DESTINATION_B, type: 'park', district: 'Quận 3', tags: ['trung tâm', 'rợp cây'], description_vi: 'Mảng xanh trung tâm.' },
    { id: 'okkio-dinh-tien-hoang', name: 'Okkio Đinh Tiên Hoàng', type: 'cafe', district: 'Quận 3', lat: 10.7868, lng: 106.6960, tags: ['specialty', 'cây xanh', 'yên'], description_vi: 'Không gian nhỏ gần các đường nhiều bóng cây, hợp nghỉ chân sau khi đi bộ.' },
  ];

  try {
    const recommendation = await sendHermesMessage(
      'Gợi ý chỗ xanh yên gần tôi để đi bộ nhẹ',
      [],
      {
        places,
        userLocation: { lat: 10.7769, lng: 106.7009, label: 'Bạn đang ở quanh Quận 1, Sài Gòn' },
      },
      {},
    );
    const selectedName = recommendation.match(/1\.\s+\*\*([^*]+)\*\*/)?.[1];
    const selectedPlace = places.find((place) => place.name === selectedName);
    assert.ok(selectedPlace);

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
    assert.match(reply, new RegExp(selectedPlace.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.match(reply, /Bản đồ đã cập nhật tuyến này/);
    assert.match(reply, /mát/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('follow-up preference mentioning đi dạo does not confirm or draw a route', async () => {
  const originalFetch = globalThis.fetch;
  let callbackCount = 0;

  globalThis.fetch = async () => {
    throw new Error('CLIProxy should not be needed for deterministic recommendation follow-up');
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
