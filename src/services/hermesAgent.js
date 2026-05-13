import { API_CONFIG } from '../config.js';
import { PROMPT_CHILL, PROMPT_MATDAY } from '../airdebtData.js';
import { normalizeRoutePreference, normalizeRouteText, normalizeRouteToolArgs } from './routeContract.js';

const MEMORY_KEY = 'mapmat_memory';
const MAX_TOOL_ROUNDS = 3;
const DEFAULT_USER_LOCATION = { lat: 10.8012, lng: 106.7406, source: 'default', label: 'Ga Metro Thảo Điền' };
const RECOMMENDATION_FLOW_RULES = `LUỒNG GỢI Ý:
- Khi user hỏi gợi ý chỗ/area ở HCMC, gom sở thích qua nhiều lượt: xanh/mát/yên, cà phê/ăn uống, khoảng cách, quận, thời điểm.
- Dùng active route origin trong ngữ cảnh app (GPS nếu user bật, manual/selected nếu có, nếu không thì demo origin); không hỏi browser/current location khi app đã có origin.
- Trả lời thân thiện, tự nhiên bằng gợi ý phù hợp, kèm lý do ngắn gắn với sở thích user.
- Không in tọa độ lat/lng thô trong câu trả lời trừ khi user hỏi rõ tọa độ.
- Chưa gọi get_route/navigate_map và chưa vẽ tuyến trong pha gợi ý.
- Chỉ khi user xác nhận rõ như ok/chốt/đi gợi ý 1/chọn chỗ đó thì mới resolve đúng gợi ý và gọi get_route từ active origin.`;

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
      description: 'Get one contextual route from the active route origin to a clear destination. Preference is optional; use coolest for explicit cool, green, shady, mát, thoáng wording.',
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
  const userLocation = context.activeOrigin || context.userLocation;
  const mapCenter = context.mapCenter;
  const registryPlaces = (context.placeRegistry || []).filter((place) => place?.name);
  return [
    Number.isFinite(Number(userLocation?.lat)) && Number.isFinite(Number(userLocation?.lng))
      ? `Active route origin của người dùng: lat=${userLocation.lat}, lng=${userLocation.lng}, source=${userLocation.source || 'default'}${userLocation.label || userLocation.name ? ` (${userLocation.label || userLocation.name})` : ''}. Dùng tọa độ này làm mặc định cho weather, search_places, get_current_environment và get_route khi args thiếu vị trí.`
      : '',
    Array.isArray(mapCenter) && mapCenter.length >= 2 ? `Tâm bản đồ hiện tại: lng=${mapCenter[0]}, lat=${mapCenter[1]}` : '',
    context.mood ? `Mood người dùng: ${context.mood}` : '',
    context.weather ? `Thời tiết/AQI: ${context.weather.temp}°C, ẩm ${context.weather.humidity}%, gió ${context.weather.wind_speed} m/s, AQI ${context.weather.aqi}, PM2.5 ${context.weather.pm25}` : '',
    context.selectedPlace ? `Địa điểm đang chọn: ${summarizePlace(context.selectedPlace)}` : '',
    context.activeDestination ? `Điểm đến active: ${summarizePlace(context.activeDestination)}` : '',
    context.routes?.length ? `Tuyến đang hiển thị: ${context.routes.slice(0, 1).map((route) => `${route.label} ${route.durationText}, ${route.distanceText}, độ dễ chịu ${route.comfortScore || 'demo'}/100`).join('; ')}` : '',
    context.places?.length ? `Địa điểm HCMC vừa tìm: ${context.places.slice(0, 8).map((place) => summarizePlace(place)).join('\n')}` : '',
    registryPlaces.length ? `Place registry active/curated/search/GPS/manual/Agent: ${registryPlaces.slice(0, 12).map((place) => summarizePlace(place)).join('\n')}` : ''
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
  const normalized = normalizeSearchText(message);
  if (includesAny(normalized, ['nhanh', 'fastest', 'quickest', 'shortest'])) return 'fastest';
  if (normalizeRoutePreference(normalized) === 'coolest') return 'coolest';
  return 'coolest';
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

function uniquePlaces(places = []) {
  const seen = new Set();
  const result = [];
  for (const place of places) {
    if (!place?.name) continue;
    const key = place.id || `${place.lat},${place.lng},${place.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(place);
  }
  return result;
}

function routeableContextPlaces(context = {}) {
  return uniquePlaces([
    context.selectedPlace,
    context.activeDestination,
    ...(context.placeRegistry || []),
    ...(context.places || []),
  ]);
}

function destinationTextFromRouteMessage(message = '') {
  return normalizeSearchText(message)
    .replace(/\b(?:tim|chi|dan)\s+duong\b/g, ' ')
    .replace(/\bduong\s+di\b/g, ' ')
    .replace(/\b(?:directions?|route)\b/g, ' ')
    .replace(/\b(?:toi|den|tới|đến|ve|về|ra|di|đi|giup|giúp|minh|mình|cho|toi|tôi)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function placeSearchAliases(place = {}) {
  return [
    normalizeSearchText(place.name || ''),
    normalizeSearchText(place.id || '').replace(/-/g, ' '),
    ...(Array.isArray(place.tags) ? place.tags.map((tag) => normalizeSearchText(tag)) : []),
  ]
    .map((alias) => alias.replace(/\b(?:tp hcm|tphcm|thanh pho ho chi minh|co so|ly thuong kiet)\b/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((alias, index, aliases) => alias && alias.length >= 3 && aliases.indexOf(alias) === index);
}

function placeMatchesRouteQuery(place = {}, normalizedMessage = '', destinationText = '') {
  return placeSearchAliases(place).some((alias) => (
    normalizedMessage.includes(alias)
    || (destinationText.length >= 4 && (alias.includes(destinationText) || destinationText.includes(alias)))
    || (alias.length >= 4 && destinationText.startsWith(alias))
    || (destinationText.length >= 4 && alias.startsWith(destinationText))
  ));
}

function findPlaceMention(message = '', context = {}) {
  const normalized = normalizeSearchText(message);
  const destinationText = destinationTextFromRouteMessage(message);
  return routeableContextPlaces(context)
    .filter((place) => place?.name)
    .sort((first, second) => String(second.name).length - String(first.name).length)
    .find((place) => placeMatchesRouteQuery(place, normalized, destinationText)) || null;
}

function placeMentionAliases(place = {}) {
  const normalizedName = normalizeSearchText(place.name || '');
  const withoutCommonType = normalizedName
    .replace(/^(cong vien|quan|cafe|ca phe|duong|hem|truc xanh)\s+/, '')
    .trim();
  return [normalizedName, withoutCommonType]
    .filter((alias, index, aliases) => alias && alias.length >= 4 && aliases.indexOf(alias) === index)
    .sort((first, second) => second.length - first.length);
}

function findRecommendedPlaceMention(message = '', recommendations = []) {
  const normalized = normalizeSearchText(message);
  return recommendations
    .filter((place) => place?.name)
    .map((place) => ({
      place,
      index: placeMentionAliases(place)
        .map((alias) => normalized.indexOf(alias))
        .filter((matchIndex) => matchIndex >= 0)
        .sort((first, second) => first - second)[0] ?? -1,
    }))
    .filter(({ index }) => index >= 0)
    .sort((first, second) => first.index - second.index || String(second.place.name).length - String(first.place.name).length)[0]?.place || null;
}

function formatLocalRouteReply(routeResult = {}, fallbackPlace = null, preference = 'fastest') {
  const route = routeResult.routes?.[0];
  if (!route) return null;

  const destinationName = routeResult.selectedPlace?.name || fallbackPlace?.name || 'điểm đến';
  const effectivePreference = normalizeRoutePreference(route.preference || routeResult.preference || preference);
  const routeLabel = normalizeSearchText(route.label || '');
  const preferenceLabel = effectivePreference === 'coolest' && !routeLabel.includes('nhanh') ? 'mát' : 'nhanh/thực tế';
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
  const userLocation = context.activeOrigin || context.userLocation || DEFAULT_USER_LOCATION;
  const args = normalizeRouteToolArgs({
    placeName: place?.name,
    fromLat: userLocation.lat,
    fromLng: userLocation.lng,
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
    if (
      !includesAny(normalizedContent, ['goi y', 'chot', 'toi moi ve tuyen', 'neu muon di', 'chua ve tuyen', 'ban chon', 'cong vien', 'nha hang', 'ca phe'])
      && !/\b[12]\s*\./.test(normalizedContent)
    ) continue;

    const matches = places
      .filter((place) => place?.name)
      .map((place) => ({
        place,
        index: placeMentionAliases(place)
          .map((alias) => normalizedContent.indexOf(alias))
          .filter((matchIndex) => matchIndex >= 0)
          .sort((first, second) => first - second)[0] ?? -1,
      }))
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

async function tryLocalRecommendationConfirmation(userMessage = '', history = [], callbacks = {}, context = {}) {
  const recommendations = extractLastRecommendedPlaces(history, context);
  if (!recommendations.length) return null;
  const mentionedPlace = findRecommendedPlaceMention(userMessage, recommendations);
  const normalizedMessage = normalizeSearchText(userMessage);
  const directNamedConfirmation = mentionedPlace && includesAny(normalizedMessage, ['di ', 'den ', 'toi ', 'chot', 'chon', 'ok']);
  if (!isConfirmationIntent(userMessage) && !directNamedConfirmation) return null;

  const place = mentionedPlace || recommendations[Math.min(confirmationIndex(userMessage), recommendations.length - 1)];
  if (!place) return null;
  const userLocation = context.activeOrigin || context.userLocation || DEFAULT_USER_LOCATION;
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

function isFiniteCoordinatePair(lat, lng) {
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
}

function sameCoordinates(first = {}, second = {}) {
  return isFiniteCoordinatePair(first.lat, first.lng)
    && isFiniteCoordinatePair(second.lat, second.lng)
    && Math.abs(Number(first.lat) - Number(second.lat)) < 0.00001
    && Math.abs(Number(first.lng) - Number(second.lng)) < 0.00001;
}

function findRouteTargetFromArgs(args = {}, context = {}) {
  const routeablePlaces = routeableContextPlaces(context);
  if (args.placeName) {
    const match = findPlaceMention(String(args.placeName), { ...context, places: routeablePlaces });
    if (match) return match;
  }

  if (isFiniteCoordinatePair(args.toLat, args.toLng)) {
    return routeablePlaces.find((place) => sameCoordinates(place, { lat: args.toLat, lng: args.toLng })) || null;
  }

  return null;
}

function enrichRouteToolArgs(toolName, rawArgs = {}, context = {}) {
  const args = normalizeRouteToolArgs(rawArgs);
  if (toolName !== 'get_route' && toolName !== 'navigate_map') return args;

  const userLocation = context.activeOrigin || context.userLocation || DEFAULT_USER_LOCATION;
  const nextArgs = { ...args };
  if (!rawArgs.preference && !rawArgs.priority && !rawArgs.mode) nextArgs.preference = 'coolest';

  if (toolName === 'get_route') {
    const target = findRouteTargetFromArgs(nextArgs, context);
    if (target) {
      nextArgs.placeName = target.name;
      nextArgs.toLat = target.lat;
      nextArgs.toLng = target.lng;
    }
    if (isFiniteCoordinatePair(userLocation.lat, userLocation.lng)) {
      nextArgs.fromLat = userLocation.lat;
      nextArgs.fromLng = userLocation.lng;
    }
  }

  return nextArgs;
}

export async function executeToolCall(toolName, args = {}, callbacks = {}, context = {}) {
  if (toolName === 'remember_user_info') return writeUserMemory(args.information || args.fact || args.note);

  const toolArgs = toolName === 'get_route' || toolName === 'navigate_map'
    ? enrichRouteToolArgs(toolName, args, context)
    : args;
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
