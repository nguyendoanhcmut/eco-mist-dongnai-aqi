import { API_CONFIG } from '../config.js';
import { PROMPT_CHILL, PROMPT_MATDAY } from '../airdebtData.js';
import { normalizeRoutePreference, normalizeRouteText, normalizeRouteToolArgs } from './routeContract.js';

const MEMORY_KEY = 'mapmat_memory';
const MAX_TOOL_ROUNDS = 3;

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
    if (directRouteReply) return directRouteReply;
  } catch {
    // If deterministic route dispatch fails, continue to Hermes and preserve normal error handling.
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
        return assistantMessage.content?.trim() || 'Hermes bị khựng một nhịp. Nhắn lại ngắn hơn giúp tôi nhé.';
      }

      if (round === MAX_TOOL_ROUNDS) {
        return 'Tôi gọi tool hơi nhiều nên dừng lại để tránh vòng lặp. Bạn nhắn lại yêu cầu cụ thể hơn nhé.';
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

    return 'Hermes chưa chốt được câu trả lời sau khi gọi tool. Thử lại giúp tôi nhé.';
  } catch (error) {
    try {
      const localRouteReply = await tryLocalRouteDispatch(userMessage, callbacks, context);
      if (localRouteReply) return localRouteReply;
    } catch {
      // Preserve the original CLIProxy failure message if local route recovery also fails.
    }

    const localRouteClarification = tryLocalRouteClarification(userMessage, context);
    if (localRouteClarification) return localRouteClarification;

    const weather = context.weather ? `AQI ${context.weather.aqi}, ${context.weather.temp}°C` : 'chưa có dữ liệu thời tiết live';
    return `CLIProxy đang ngủ quên: ${error.message}. Dữ liệu hiện có: ${weather}. Hỏi lại sau một nhịp nhé.`;
  }
}
