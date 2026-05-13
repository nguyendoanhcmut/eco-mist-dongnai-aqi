import { API_CONFIG } from '../config.js';
import { PROMPT_CHILL, PROMPT_MATDAY } from '../airdebtData.js';
import { normalizeRoutePreference, normalizeRouteText, normalizeRouteToolArgs } from './routeContract.js';

const MEMORY_KEY = 'mapmat_memory';
const MAX_TOOL_ROUNDS = 3;
const FIXED_USER_LOCATION = { lat: 10.7769, lng: 106.7009 };
const FOOD_CAPABLE_PLACE_TYPES = new Set(['restaurant', 'cafe', 'mall']);
const RECOMMENDATION_FLOW_RULES = `LUỒNG GỢI Ý:
- Khi user hỏi gợi ý chỗ/area ở HCMC, gom sở thích qua nhiều lượt: xanh/mát/yên, cà phê/ăn uống, khoảng cách, quận, thời điểm.
- Dùng ngữ cảnh địa điểm HCMC và vị trí cố định lat=10.7769,lng=106.7009; không hỏi browser/current location.
- Trả lời thân thiện, tự nhiên bằng gợi ý phù hợp, kèm lý do ngắn gắn với sở thích user.
- Không in tọa độ lat/lng thô trong câu trả lời trừ khi user hỏi rõ tọa độ.
- Chưa gọi get_route/navigate_map và chưa vẽ tuyến trong pha gợi ý.
- Chỉ khi user xác nhận rõ như ok/chốt/đi gợi ý 1/chọn chỗ đó thì mới resolve đúng gợi ý và gọi get_route từ vị trí cố định.`;

export const AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'search_places',
      description: 'Search for nearby places in Saigon by category or keyword.',
      parameters: {
        type: 'object',
        properties: {
          category: { type: 'string', description: 'Place category, e.g. restaurant, cafe, park, hospital, pharmacy.' },
          keyword: { type: 'string', description: 'Optional place name or search keyword.' },
          lat: { type: 'number', description: 'Latitude to search around.' },
          lng: { type: 'number', description: 'Longitude to search around.' },
          radius: { type: 'number', description: 'Search radius in meters.' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'get_route',
      description: 'Get one contextual route from the fixed user location to a clear destination. Preference is optional; use coolest for explicit cool, green, shady, mát, thoáng wording.',
      parameters: {
        type: 'object',
        properties: {
          placeName: { type: 'string', description: 'Known place name to route to.' },
          fromLat: { type: 'number' },
          fromLng: { type: 'number' },
          toLat: { type: 'number' },
          toLng: { type: 'number' },
          preference: { type: 'string', enum: ['fastest', 'coolest', 'cool', 'green', 'mát', 'thoáng'], description: 'fastest for quickest route, coolest/cool/green/mát/thoáng for the more comfortable route.' },
          priority: { type: 'string', enum: ['fastest', 'coolest', 'cool', 'green', 'mát', 'thoáng'], description: 'Alias for route preference.' },
          mode: { type: 'string', enum: ['fastest', 'coolest', 'cool', 'green', 'mát', 'thoáng'], description: 'Alias for route preference.' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'get_current_environment',
      description: 'Get the current weather and air-quality context for the user or a coordinate.',
      parameters: {
        type: 'object',
        properties: {
          lat: { type: 'number' },
          lng: { type: 'number' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'navigate_map',
      description: 'Move the app map to a named place, select it, and draw route if available.',
      parameters: {
        type: 'object',
        properties: {
          placeName: { type: 'string', description: 'Name of the place to navigate to.' },
          lat: { type: 'number' },
          lng: { type: 'number' },
          zoom: { type: 'number' },
          preference: { type: 'string', enum: ['fastest', 'coolest', 'cool', 'green', 'mát', 'thoáng'] },
          priority: { type: 'string', enum: ['fastest', 'coolest', 'cool', 'green', 'mát', 'thoáng'] },
          mode: { type: 'string', enum: ['fastest', 'coolest', 'cool', 'green', 'mát', 'thoáng'] }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'remember_user_info',
      description: 'Remember stable user information such as name, preferences, allergies, or travel habits.',
      parameters: {
        type: 'object',
        properties: {
          information: { type: 'string', description: 'The concise fact to remember about the user.' }
        },
        required: ['information']
      }
    }
  }
];

function safeLocalStorage() {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  return window.localStorage;
}

function readUserMemory() {
  try {
    return safeLocalStorage()?.getItem(MEMORY_KEY) || '';
  } catch {
    return '';
  }
}

function writeUserMemory(information) {
  const fact = String(information || '').trim();
  if (!fact) return { ok: false, error: 'Không có thông tin để ghi nhớ.' };

  try {
    const storage = safeLocalStorage();
    if (!storage) return { ok: false, error: 'localStorage chưa sẵn sàng.' };
    const current = storage.getItem(MEMORY_KEY) || '';
    const lines = current.split('\n').map((line) => line.trim()).filter(Boolean);
    if (!lines.includes(fact)) lines.push(fact);
    const nextMemory = lines.join('\n');
    storage.setItem(MEMORY_KEY, nextMemory);
    return { ok: true, memory: nextMemory };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

function summarizePlace(place) {
  return [
    place.id ? `id=${place.id}` : '',
    place.name || '',
    place.type ? `type=${place.type}` : '',
    place.district ? `district=${place.district}` : '',
    Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lng)) ? `lat=${place.lat},lng=${place.lng}` : '',
    Array.isArray(place.tags) && place.tags.length ? `tags=${place.tags.slice(0, 4).join('|')}` : '',
    place.description_vi ? `description_vi=${place.description_vi}` : ''
  ].filter(Boolean).join(' | ');
}

function buildContext(context = {}) {
  const userLocation = context.userLocation;
  const mapCenter = context.mapCenter;
  return [
    Number.isFinite(Number(userLocation?.lat)) && Number.isFinite(Number(userLocation?.lng))
      ? `Vị trí cố định của người dùng: lat=${userLocation.lat}, lng=${userLocation.lng}${userLocation.label ? ` (${userLocation.label})` : ''}. Dùng tọa độ này làm mặc định cho weather, search_places, get_current_environment và get_route khi args thiếu vị trí.`
      : '',
    Array.isArray(mapCenter) && mapCenter.length >= 2 ? `Tâm bản đồ hiện tại: lng=${mapCenter[0]}, lat=${mapCenter[1]}` : '',
    context.mood ? `Mood người dùng: ${context.mood}` : '',
    context.weather ? `Thời tiết/AQI: ${context.weather.temp}°C, ẩm ${context.weather.humidity}%, gió ${context.weather.wind_speed} m/s, AQI ${context.weather.aqi}, PM2.5 ${context.weather.pm25}` : '',
    context.selectedPlace ? `Địa điểm đang chọn: ${summarizePlace(context.selectedPlace)}` : '',
    context.routes?.length ? `Tuyến đang hiển thị: ${context.routes.slice(0, 1).map((route) => `${route.label} ${route.durationText}, ${route.distanceText}, độ dễ chịu ${route.comfortScore || 'demo'}/100`).join('; ')}` : '',
    context.places?.length ? `Địa điểm HCMC vừa tìm: ${context.places.slice(0, 8).map((place) => summarizePlace(place)).join('\n')}` : ''
  ].filter(Boolean).join('\n');
}

function buildSystemPrompt(context = {}, personaMode = 'chill') {
  const contextText = buildContext(context);
  const personaPrompt = personaMode === 'matday' ? PROMPT_MATDAY : PROMPT_CHILL;
  const memory = readUserMemory();
  const now = new Date();
  const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const hour = now.getHours();
  const timeHint = (() => {
    if (hour >= 6 && hour < 11) return 'Buổi sáng, nắng nhẹ, hợp đi bộ.';
    if (hour >= 11 && hour < 14) return 'Giữa trưa, nắng gắt, UV cao, nên indoor.';
    if (hour >= 14 && hour < 17) return 'Chiều, nắng giảm dần, thoáng hơn.';
    if (hour >= 17 && hour < 20) return 'Chiều tối, mát mẻ, lý tưởng để ra ngoài.';
    if (hour >= 20 && hour < 23) return 'Tối, mát và thoáng.';
    return 'Khuya rồi, nên nghỉ ngơi.';
  })();

  return `${personaPrompt}

Thời gian hiện tại: ${timeStr}. ${timeHint}

${RECOMMENDATION_FLOW_RULES}

Thông tin đã nhớ về người dùng:
${memory || 'Chưa có thông tin đã lưu.'}

Ngữ cảnh app hiện tại:
${contextText || 'Chưa có dữ liệu, trả lời thật thà.'}`;
}

function normalizeHistory(history = []) {
  return history.slice(-8).map((message) => ({ role: message.role, content: message.content }));
}

function parseToolArgs(rawArgs) {
  if (!rawArgs) return {};
  if (typeof rawArgs === 'object') return rawArgs;
  try {
    return JSON.parse(rawArgs);
  } catch {
    return {};
  }
}

function normalizeSearchText(value = '') {
  return normalizeRouteText(value);
}

function isRouteIntent(message = '') {
  const normalized = normalizeSearchText(message);
  return [
    'tim duong',
    'chi duong',
    'dan duong',
    'duong di',
    'directions',
    'direction',
    'route',
  ].some((keyword) => normalized.includes(keyword));
}

function routePreferenceFromMessage(message = '') {
  return normalizeRoutePreference(normalizeSearchText(message));
}

function includesAny(text = '', keywords = []) {
  return keywords.some((keyword) => text.includes(keyword));
}

function userAskedForCoordinates(message = '') {
  const normalized = normalizeSearchText(message);
  return includesAny(normalized, ['toa do', 'kinh do', 'vi do', 'lat', 'lng', 'longitude', 'latitude', 'coordinates', 'coordinate']);
}

function sanitizeVisibleReply(reply = '', userMessage = '') {
  const text = String(reply || '').trim();
  if (!text || userAskedForCoordinates(userMessage)) return text;

  return text
    .replace(/\s*\(\s*-?\d{1,3}(?:\.\d{3,})\s*,\s*-?\d{1,3}(?:\.\d{3,})\s*\)/g, '')
    .replace(/\b-?\d{1,3}(?:\.\d{3,})\s*,\s*-?\d{1,3}(?:\.\d{3,})\b/g, '')
    .replace(/\b(?:lat|latitude|lng|long|longitude|vĩ độ|kinh độ)\s*[:=]\s*-?\d{1,3}(?:\.\d+)?\s*,?\s*/gi, '')
    .replace(/\bTính từ vị trí cố định\b\s*/gi, '')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function findPlaceMention(message = '', context = {}) {
  const normalized = normalizeSearchText(message);
  return (context.places || [])
    .filter((place) => place?.name)
    .sort((first, second) => String(second.name).length - String(first.name).length)
    .find((place) => normalized.includes(normalizeSearchText(place.name))) || null;
}

function formatLocalRouteReply(routeResult = {}, fallbackPlace = null, preference = 'fastest') {
  const route = routeResult.routes?.[0];
  if (!route) return null;

  const destinationName = routeResult.selectedPlace?.name || fallbackPlace?.name || 'điểm đến';
  const preferenceLabel = preference === 'coolest' ? 'mát' : 'nhanh';
  const distance = route.distanceText || `${Math.round((route.distance || 0) / 100) / 10} km`;
  const duration = route.durationText || `${Math.round((route.duration || 0) / 60)} phút`;
  const comfort = Number.isFinite(Number(route.comfortScore))
    ? ` Độ dễ chịu ${Math.round(route.comfortScore)}/100${route.comfortLabel ? ` (${route.comfortLabel})` : ''}.`
    : '';

  return `Đã tính tuyến ${preferenceLabel} tới ${destinationName}: ${distance}, khoảng ${duration}.${comfort} Bản đồ đã cập nhật tuyến này.`;
}

async function tryLocalRouteDispatch(userMessage, callbacks = {}, context = {}) {
  if (!isRouteIntent(userMessage)) return null;

  const place = findPlaceMention(userMessage, context);
  if (!place) return null;

  const preference = routePreferenceFromMessage(userMessage);
  const args = normalizeRouteToolArgs({
    placeName: place?.name,
    toLat: place?.lat,
    toLng: place?.lng,
    preference,
  });

  const toolResult = await executeToolCall('get_route', args, callbacks, context);
  const routeResult = toolResult?.result;
  if (!routeResult?.routes?.length) return null;

  return formatLocalRouteReply(routeResult, place, preference);
}

function tryLocalRouteClarification(userMessage, context = {}) {
  if (!isRouteIntent(userMessage)) return null;
  if (findPlaceMention(userMessage, context)) return null;
  return 'Bạn muốn đi tới chỗ nào? Nói tên điểm đến thôi, tôi tính tuyến cho gọn.';
}

function conversationPreferenceText(userMessage = '', history = []) {
  return [
    ...history.filter((message) => message.role === 'user').map((message) => message.content),
    userMessage,
  ].map((message) => normalizeSearchText(message)).join('\n');
}

function hasEarlierRecommendationIntent(history = []) {
  return history.some((message) => message.role === 'user' && isRecommendationIntent(message.content));
}

function isFoodIntent(message = '') {
  const normalized = normalizeSearchText(message);
  return /(?:^|\s)an(?:\s|$)/.test(normalized)
    || includesAny(normalized, [
      'doi',
      'lot da',
      'an gi',
      'an ko',
      'an khong',
      'an uong',
      'do an',
      'cho an',
      'quan an',
      'nha hang',
      'mon ',
      'food',
      'restaurant',
      'com ',
      'pho ',
      'bun ',
      'bua ',
      'trua',
      'bua toi',
      'an toi',
      'snack',
    ]);
}

function hasHungryFoodIntent(preferenceText = '') {
  const normalized = normalizeSearchText(preferenceText);
  return includesAny(normalized, ['doi', 'lot da', 'hungry']);
}

function isRecommendationIntent(message = '') {
  const normalized = normalizeSearchText(message);
  if (isRouteIntent(message)) return false;
  if (isFoodIntent(normalized)) return true;

  return includesAny(normalized, [
    'goi y',
    'de xuat',
    'recommend',
    'suggest',
    'nen di dau',
    'di dau',
    'cho nao',
    'gan toi',
    'quanh day',
  ]) || (
    normalized.includes('muon')
    && includesAny(normalized, ['xanh', 'mat', 'thoang', 'yen', 'ca phe', 'an', 'di bo', 'di dao', 'cong vien'])
  );
}

function isRecommendationContinuation(userMessage = '', history = []) {
  if (!hasEarlierRecommendationIntent(history)) return false;
  const normalized = normalizeSearchText(userMessage);
  return includesAny(normalized, ['xanh', 'mat', 'thoang', 'yen', 'ca phe', 'an', 'doi', 'lot da', 'quan an', 'di bo', 'di dao', 'gan', 'xa', 'quan', 'trong nha', 'ngoai troi']);
}

function isConfirmationIntent(message = '') {
  const normalized = normalizeSearchText(message).trim();
  if (['ok', 'okay', 'oke', 'duoc', 'chot', 'chon', 'di', 'toi'].includes(normalized)) return true;
  return /(?:goi y|so|chon)\s*[12]/.test(normalized)
    || /\b(?:ok|chot|chon)\b/.test(normalized)
    || /\bdi\s+(?:goi y|toi|den|cho do|luon|ngay|thoi)\b/.test(normalized)
    || includesAny(normalized, ['toi do', 'cho do']);
}

function confirmationIndex(message = '') {
  const normalized = normalizeSearchText(message);
  const explicit = normalized.match(/(?:goi y|so|chon|di)\s*(\d+)/) || normalized.match(/\b([12])\b/);
  if (!explicit) return 0;
  const index = Number(explicit[1]) - 1;
  return Number.isInteger(index) && index >= 0 ? index : 0;
}

function extractLastRecommendedPlaces(history = [], context = {}) {
  const assistantMessages = history.filter((message) => message.role === 'assistant').reverse();
  const places = context.places || [];

  for (const message of assistantMessages) {
    const content = String(message.content || '');
    const normalizedContent = normalizeSearchText(content);
    if (!includesAny(normalizedContent, ['goi y', 'chot', 'toi moi ve tuyen', 'neu muon di'])) continue;

    const matches = places
      .filter((place) => place?.name)
      .map((place) => ({ place, index: normalizedContent.indexOf(normalizeSearchText(place.name)) }))
      .filter(({ index }) => index >= 0)
      .sort((first, second) => first.index - second.index)
      .map(({ place }) => place);

    const uniqueMatches = [];
    for (const place of matches) {
      if (!uniqueMatches.some((item) => item.id === place.id)) uniqueMatches.push(place);
    }
    if (uniqueMatches.length) return uniqueMatches;
  }

  return [];
}

function distanceKm(first, second) {
  if (!Number.isFinite(Number(first?.lat)) || !Number.isFinite(Number(first?.lng))) return Number.POSITIVE_INFINITY;
  if (!Number.isFinite(Number(second?.lat)) || !Number.isFinite(Number(second?.lng))) return Number.POSITIVE_INFINITY;
  const lat1 = Number(first.lat) * Math.PI / 180;
  const lat2 = Number(second.lat) * Math.PI / 180;
  const deltaLat = (Number(second.lat) - Number(first.lat)) * Math.PI / 180;
  const deltaLng = (Number(second.lng) - Number(first.lng)) * Math.PI / 180;
  const a = Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function inferRecommendationPreferences(preferenceText = '') {
  const normalized = normalizeSearchText(preferenceText);
  const wantsFood = isFoodIntent(normalized);
  const wantsCoolComfort = includesAny(normalized, ['mat', 'thoang', 'bong', 'may lanh', 'tru nang', 'tranh nang', 'trong nha', 'indoor', 'shade', 'cool']);

  return {
    cafe: includesAny(normalized, ['ca phe', 'cafe', 'coffee']),
    food: wantsFood,
    hungry: hasHungryFoodIntent(normalized),
    restaurant: includesAny(normalized, ['nha hang', 'restaurant']),
    cool: wantsCoolComfort,
    green: includesAny(normalized, ['xanh', 'cay', 'bong', 'mat', 'cong vien', 'di bo', 'di dao', 'shade', 'green']),
    quiet: includesAny(normalized, ['yen', 'lang', 'it on', 'nhe', 'chill']),
    indoor: includesAny(normalized, ['trong nha', 'may lanh', 'tru nang', 'indoor', 'lam viec']),
    river: includesAny(normalized, ['ven song', 'ven ho', 'song', 'ho ', 'gio']),
    near: includesAny(normalized, ['gan toi', 'gan t', 'gan minh', 'gan tui', 'quanh day', 'gan day', 'gan nha', 'khong xa']),
  };
}

function isFoodCapablePlace(place) {
  return FOOD_CAPABLE_PLACE_TYPES.has(place?.type);
}

function isStreetOrSceneryIntent(preferenceText = '') {
  return includesAny(preferenceText, [
    'di bo',
    'di dao',
    'duong xanh',
    'duong mat',
    'pho di bo',
    'tuyen',
    'street',
    'route scenery',
    'canh dep',
    'ngam canh',
  ]);
}

function isTooVagueRecommendationRequest(userMessage = '', history = []) {
  if (isRecommendationContinuation(userMessage, history)) return false;
  const normalizedMessage = normalizeSearchText(userMessage).trim();
  const remainingMeaning = normalizedMessage
    .replace(/\b(goi y|de xuat|recommend|suggest|cho nao|nen di dau|di dau|gan toi|quanh day|co|khong|ko|cho|minh|toi|em|anh|chi|di|voi|nhe|giup|duoc)\b/g, '')
    .replace(/\s+/g, '');
  if (!remainingMeaning) return true;

  const preferenceText = conversationPreferenceText(userMessage, history);
  const preferences = inferRecommendationPreferences(preferenceText);
  return !preferences.food
    && !preferences.cafe
    && !preferences.green
    && !preferences.quiet
    && !preferences.indoor
    && !preferences.river;
}

function scoreRecommendationPlace(place, preferences, preferenceText, userLocation) {
  const placeText = normalizeSearchText([
    place.name,
    place.type,
    place.district,
    ...(place.tags || []),
    place.description_vi,
  ].filter(Boolean).join(' '));
  let score = 0;

  if (preferences.cafe && place.type === 'cafe') score += 14;
  if (preferences.food && place.type === 'restaurant') score += 22;
  if (preferences.food && ['cafe', 'mall'].includes(place.type)) score += 8;
  if (preferences.food && !isFoodCapablePlace(place)) score -= 24;
  if (preferences.green && !preferences.food && ['park', 'greenway'].includes(place.type)) score += 12;
  if (preferences.indoor && ['cafe', 'coworking', 'mall', 'restaurant'].includes(place.type)) score += 8;
  if (preferences.river && includesAny(placeText, ['ven song', 'ven ho', 'kenh', 'ho ', 'gio'])) score += 8;
  if (preferences.quiet && includesAny(placeText, ['yen', 'thoang', 'it', 'nhe', 'chill', 'san vuon'])) score += 7;
  if (preferences.green && includesAny(placeText, ['xanh', 'cay', 'mat', 'bong', 'cong vien', 'di bo', 'di dao', 'san vuon', 'may lanh', 'trong nha', 'tranh nang'])) {
    score += preferences.food && !['restaurant', 'cafe', 'mall'].includes(place.type) ? 0 : 7;
  }
  if (preferences.cafe && includesAny(placeText, ['ca phe', 'coffee', 'specialty'])) score += 5;
  if (preferences.food && includesAny(placeText, ['mon', 'com', 'nha hang', 'quan', 'may lanh', 'trong nha', 'tranh nang', 'san vuon'])) score += 7;
  if (normalizeSearchText(place.district || '') && preferenceText.includes(normalizeSearchText(place.district))) score += 10;

  const km = distanceKm(userLocation, place);
  if (preferences.near) score += Math.max(0, 8 - km);
  else score += Math.max(0, 4 - km / 3);

  return score;
}

function buildRecommendationReason(place, preferences, userLocation) {
  const placeText = normalizeSearchText([place.type, ...(place.tags || []), place.description_vi].filter(Boolean).join(' '));
  const reasons = [];
  const wantsFoodComfort = preferences.food && (preferences.green || preferences.indoor || preferences.cool);
  if (preferences.food && place.type === 'restaurant') reasons.push('có đồ ăn tiện ghé');
  if (preferences.food && place.type === 'mall') reasons.push('có nhiều lựa chọn ăn uống trong nhà');
  if (preferences.food && place.type === 'cafe') reasons.push(wantsFoodComfort ? 'có thể lót dạ nhẹ, ngồi mát hơn' : 'có thể lót dạ nhẹ');
  if (preferences.green && includesAny(placeText, ['xanh', 'cay', 'mat', 'bong', 'cong vien', 'di bo', 'di dao'])) reasons.push('hợp gu xanh/mát');
  if (wantsFoodComfort && includesAny(placeText, ['may lanh', 'trong nha', 'tranh nang', 'san vuon', 'thoang'])) reasons.push('ngồi ăn đỡ nóng hơn');
  if (preferences.quiet && includesAny(placeText, ['yen', 'thoang', 'san vuon', 'it'])) reasons.push('đỡ ồn và thoáng hơn');
  if (preferences.cafe && place.type === 'cafe') reasons.push('đúng mood cà phê');
  if (preferences.indoor && includesAny(placeText, ['trong nha', 'may lanh'])) reasons.push('trú nắng ổn');
  if (preferences.river && includesAny(placeText, ['ven song', 'ven ho', 'kenh', 'gio'])) reasons.push('có khoảng thoáng/gió');

  const km = distanceKm(userLocation, place);
  if (Number.isFinite(km) && km < 3) reasons.push('khá gần khu bạn');
  if (!reasons.length && place.description_vi) reasons.push(place.description_vi.split(/[,.]/)[0].toLowerCase());

  return reasons.slice(0, 2).join(', ');
}

function recommendationIntro(preferences) {
  const wantsFoodComfort = preferences.food && (preferences.green || preferences.indoor || preferences.cool);
  if (preferences.food && preferences.hungry && wantsFoodComfort) {
    return 'Có vài chỗ ăn hợp lúc bạn đói và muốn mát hơn:';
  }
  if (preferences.food && wantsFoodComfort) {
    return 'Có vài chỗ ăn hợp tiêu chí mát/thoải mái quanh khu bạn:';
  }
  if (preferences.restaurant) {
    return 'Có, mình thấy vài nhà hàng gần khu bạn đang ở:';
  }
  if (preferences.food && preferences.hungry) {
    return 'Có vài chỗ ăn gần khu bạn, ghé nhanh được:';
  }
  if (preferences.food) {
    return 'Mình thấy vài chỗ ăn gần khu bạn đang ở:';
  }
  if (preferences.cafe && (preferences.green || preferences.quiet)) {
    return 'Mình hiểu là bạn muốn một chỗ cà phê dễ chịu, hơi xanh/yên quanh khu trung tâm:';
  }
  if (preferences.green || preferences.quiet) {
    return 'Mình chọn vài chỗ xanh/mát, dễ thở quanh vị trí hiện tại cho bạn nè:';
  }
  if (preferences.indoor) {
    return 'Nếu muốn né nóng trong nhà, mấy chỗ quanh khu trung tâm này hợp hơn:';
  }
  return 'Mình chọn vài gợi ý quanh vị trí hiện tại ở khu trung tâm cho bạn:';
}

function selectRecommendationPlaces(userMessage = '', history = [], context = {}) {
  const places = (context.places || []).filter((place) => (
    place?.name
    && Number.isFinite(Number(place.lat))
    && Number.isFinite(Number(place.lng))
  ));
  if (places.length < 2) return [];

  const preferenceText = conversationPreferenceText(userMessage, history);
  const preferences = inferRecommendationPreferences(preferenceText);
  const userLocation = context.userLocation || FIXED_USER_LOCATION;
  const allowStreetLikePlaces = isStreetOrSceneryIntent(preferenceText);
  const foodCapablePlaces = preferences.food
    ? places.filter((place) => isFoodCapablePlace(place))
    : [];
  const candidatePlaces = preferences.food && !allowStreetLikePlaces
    ? foodCapablePlaces
    : foodCapablePlaces.length >= 2 ? foodCapablePlaces : places;

  return candidatePlaces
    .map((place) => ({
      place,
      score: scoreRecommendationPlace(place, preferences, preferenceText, userLocation),
    }))
    .sort((first, second) => second.score - first.score || distanceKm(userLocation, first.place) - distanceKm(userLocation, second.place))
    .slice(0, 2)
    .map(({ place }) => place);
}

function formatRecommendationReply(recommendations = [], userMessage = '', history = [], context = {}) {
  const preferenceText = conversationPreferenceText(userMessage, history);
  const preferences = inferRecommendationPreferences(preferenceText);
  const userLocation = context.userLocation || FIXED_USER_LOCATION;
  const lines = recommendations.map((place, index) => {
    const reason = buildRecommendationReason(place, preferences, userLocation);
    return `${index + 1}. **${place.name}** (${place.district || 'TP.HCM'}) — ${reason || 'hợp ngữ cảnh bạn vừa nói'}.`;
  });

  return `${recommendationIntro(preferences)}\n${lines.join('\n')}\nBạn ưng chỗ nào thì nhắn "đi gợi ý 1" hoặc "chốt gợi ý 2", mình mới vẽ tuyến nhé.`;
}

async function tryLocalRecommendationConfirmation(userMessage = '', history = [], callbacks = {}, context = {}) {
  if (!isConfirmationIntent(userMessage)) return null;
  const recommendations = extractLastRecommendedPlaces(history, context);
  if (!recommendations.length) return null;

  const place = recommendations[Math.min(confirmationIndex(userMessage), recommendations.length - 1)];
  if (!place) return null;
  const userLocation = context.userLocation || FIXED_USER_LOCATION;
  const args = normalizeRouteToolArgs({
    placeName: place.name,
    fromLat: userLocation.lat,
    fromLng: userLocation.lng,
    toLat: place.lat,
    toLng: place.lng,
    preference: 'coolest',
  });
  const toolResult = await executeToolCall('get_route', args, callbacks, context);
  const routeResult = toolResult?.result;
  if (!routeResult?.routes?.length) return `Tôi chốt ${place.name} rồi, nhưng route tool chưa trả được tuyến để vẽ.`;

  return `Đã chốt ${place.name}. ${formatLocalRouteReply(routeResult, place, 'coolest')}`;
}

function tryLocalRecommendation(userMessage = '', history = [], context = {}) {
  if (!isRecommendationIntent(userMessage) && !isRecommendationContinuation(userMessage, history)) return null;
  if (isTooVagueRecommendationRequest(userMessage, history)) {
    return 'Bạn muốn mình nghiêng về chỗ ăn, cà phê, đi dạo xanh mát hay chỗ trong nhà mát hơn?';
  }
  const recommendations = selectRecommendationPlaces(userMessage, history, context);
  if (!recommendations.length) return 'Mình chưa có đủ chỗ phù hợp trong dữ liệu hiện tại. Bạn muốn ưu tiên ăn, cà phê hay đi dạo xanh mát?';
  return formatRecommendationReply(recommendations, userMessage, history, context);
}

async function callAppTool(callbacks = {}, toolName, args) {
  if (typeof callbacks.onToolAction === 'function') return callbacks.onToolAction(toolName, args);
  if (typeof callbacks[toolName] === 'function') return callbacks[toolName](args);

  const camelName = toolName.replace(/_([a-z])/g, (_, char) => char.toUpperCase());
  if (typeof callbacks[camelName] === 'function') return callbacks[camelName](args);

  return null;
}

function fallbackToolResult(toolName, args, context = {}) {
  if (toolName === 'search_places') {
    return {
      ok: true,
      source: 'context',
      places: (context.places || []).filter((place) => {
        const keyword = (args.keyword || args.category || '').toLowerCase();
        if (!keyword) return true;
        return place.name?.toLowerCase().includes(keyword) || place.type?.toLowerCase().includes(keyword);
      }).slice(0, 8)
    };
  }

  if (toolName === 'get_route') {
    return { ok: true, source: 'context', routes: context.routes || [], selectedPlace: context.selectedPlace || null };
  }

  if (toolName === 'get_current_environment') {
    return { ok: true, source: 'context', weather: context.weather || null };
  }

  if (toolName === 'navigate_map') {
    return { ok: false, error: 'Không có callback điều hướng bản đồ trong app.' };
  }

  return { ok: false, error: `Tool không được hỗ trợ: ${toolName}` };
}

export async function executeToolCall(toolName, args = {}, callbacks = {}, context = {}) {
  if (toolName === 'remember_user_info') return writeUserMemory(args.information || args.fact || args.note);

  const toolArgs = toolName === 'get_route' || toolName === 'navigate_map' ? normalizeRouteToolArgs(args) : args;
  const appResult = await callAppTool(callbacks, toolName, toolArgs);
  if (appResult !== null && appResult !== undefined) return { ok: true, result: appResult };

  return fallbackToolResult(toolName, toolArgs, context);
}

async function requestChatCompletion(messages, options = {}) {
  const response = await fetch(API_CONFIG.cliProxy, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${API_CONFIG.cliProxyKey}` },
    body: JSON.stringify({
      model: API_CONFIG.cliModel,
      messages,
      ...(options.tools === false ? {} : { tools: AGENT_TOOLS, tool_choice: 'auto' }),
      temperature: options.temperature ?? 0.85,
      max_tokens: options.maxTokens ?? 1200
    })
  });
  if (!response.ok) throw new Error(`CLIProxy trả mã ${response.status}`);
  return response.json();
}

export async function compactHermesHistory(history = []) {
  if (!history.length) return '';
  const transcript = history.map((message) => `${message.role}: ${message.content}`).join('\n');
  const data = await requestChatCompletion([
    { role: 'system', content: 'Summarize this conversation in Vietnamese, 3-4 sentences max' },
    { role: 'user', content: transcript }
  ], { tools: false, temperature: 0.2, maxTokens: 450 });
  return data.choices?.[0]?.message?.content?.trim() || 'Cuộc trò chuyện cũ đã được rút gọn nhưng không có tóm tắt chi tiết.';
}

export async function sendHermesMessage(userMessage, history = [], context = {}, callbacks = {}, personaMode = 'chill') {
  try {
    const directRouteReply = await tryLocalRouteDispatch(userMessage, callbacks, context);
    if (directRouteReply) return sanitizeVisibleReply(directRouteReply, userMessage);
  } catch {
    // If deterministic route dispatch fails, continue to Hermes and preserve normal error handling.
  }

  try {
    const confirmationReply = await tryLocalRecommendationConfirmation(userMessage, history, callbacks, context);
    if (confirmationReply) return sanitizeVisibleReply(confirmationReply, userMessage);
  } catch {
    // Preserve normal Hermes fallback if recommendation confirmation routing cannot complete.
  }

  const recommendationReply = tryLocalRecommendation(userMessage, history, context);
  if (recommendationReply) return sanitizeVisibleReply(recommendationReply, userMessage);

  const messages = [
    { role: 'system', content: buildSystemPrompt(context, personaMode) },
    ...normalizeHistory(history),
    { role: 'user', content: userMessage }
  ];

  try {
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round += 1) {
      const data = await requestChatCompletion(messages);
      const assistantMessage = data.choices?.[0]?.message || {};
      const toolCalls = assistantMessage.tool_calls || [];

      if (!toolCalls.length) {
        return sanitizeVisibleReply(assistantMessage.content?.trim() || 'Hermes bị khựng một nhịp. Nhắn lại ngắn hơn giúp tôi nhé.', userMessage);
      }

      if (round === MAX_TOOL_ROUNDS) {
        return sanitizeVisibleReply('Tôi gọi tool hơi nhiều nên dừng lại để tránh vòng lặp. Bạn nhắn lại yêu cầu cụ thể hơn nhé.', userMessage);
      }

      messages.push({
        role: 'assistant',
        content: assistantMessage.content || '',
        tool_calls: toolCalls
      });

      for (const toolCall of toolCalls) {
        const toolName = toolCall.function?.name;
        const args = parseToolArgs(toolCall.function?.arguments);
        const result = await executeToolCall(toolName, args, callbacks, context);
        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          name: toolName,
          content: JSON.stringify(result)
        });
      }
    }

    return sanitizeVisibleReply('Hermes chưa chốt được câu trả lời sau khi gọi tool. Thử lại giúp tôi nhé.', userMessage);
  } catch (error) {
    try {
      const localRouteReply = await tryLocalRouteDispatch(userMessage, callbacks, context);
      if (localRouteReply) return sanitizeVisibleReply(localRouteReply, userMessage);
    } catch {
      // Preserve the original CLIProxy failure message if local route recovery also fails.
    }

    const localRouteClarification = tryLocalRouteClarification(userMessage, context);
    if (localRouteClarification) return sanitizeVisibleReply(localRouteClarification, userMessage);

    const weather = context.weather ? `AQI ${context.weather.aqi}, ${context.weather.temp}°C` : 'chưa có dữ liệu thời tiết live';
    return sanitizeVisibleReply(`CLIProxy đang ngủ quên: ${error.message}. Dữ liệu hiện có: ${weather}. Hỏi lại sau một nhịp nhé.`, userMessage);
  }
}
