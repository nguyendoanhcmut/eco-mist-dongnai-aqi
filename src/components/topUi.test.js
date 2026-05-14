import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const componentDir = dirname(fileURLToPath(import.meta.url));
const srcDir = join(componentDir, '..');

function read(relativePath) {
  return readFileSync(join(srcDir, relativePath), 'utf8');
}

function cssNumber(source, selector, property) {
  const block = source.match(new RegExp(`${selector.replaceAll('.', '\\.')}\\s*\\{([^}]+)\\}`))?.[1] || '';
  const value = block.match(new RegExp(`${property}:\\s*([0-9.]+)(?:px)?`))?.[1];
  return Number(value);
}

function cssBlock(source, selector) {
  return source.match(new RegExp(`${selector.replaceAll('.', '\\.')}\\s*\\{([^}]+)\\}`))?.[1] || '';
}

test('top chrome keeps search on the far left and compact status on the right', () => {
  const appSource = read('App.jsx');
  const searchCss = read('components/SearchBar.css');
  const dashboardCss = read('components/Dashboard.css');

  assert.ok(appSource.indexOf('<SearchBar') < appSource.indexOf('<Dashboard'));
  assert.equal(cssNumber(searchCss, '.search-bar', 'top'), 10);
  assert.equal(cssNumber(searchCss, '.search-bar', 'left'), 14);
  assert.doesNotMatch(cssBlock(searchCss, '.search-bar'), /translateX\(-50%\)/);
  assert.equal(cssNumber(dashboardCss, '.dashboard', 'top'), 10);
  assert.equal(cssNumber(dashboardCss, '.dashboard', 'right'), 14);
  assert.doesNotMatch(cssBlock(dashboardCss, '.dashboard'), /translateX\(-50%\)/);
  assert.match(read('App.css'), /--top-chrome-height:\s*64px/);
  assert.match(searchCss, /z-index:\s*12/);
});

test('search bar uses a more prominent glass surface and focus treatment', () => {
  const searchCss = read('components/SearchBar.css');
  const wrapBlock = cssBlock(searchCss, '.search-input-wrap');
  const focusBlock = cssBlock(searchCss, '.search-input-wrap:focus-within');
  const placeholderBlock = cssBlock(searchCss, '.search-input-wrap input::placeholder');

  assert.equal(cssNumber(searchCss, '.search-input-wrap', 'min-height') >= 46, true);
  assert.match(wrapBlock, /border:\s*1px solid rgba\(248,\s*250,\s*252,\s*0\.34\)/);
  assert.match(wrapBlock, /background:\s*linear-gradient/);
  assert.match(wrapBlock, /box-shadow:\s*0 18px 54px rgba\(2,\s*6,\s*23,\s*0\.44\)/);
  assert.match(focusBlock, /border-color:\s*rgba\(197,\s*165,\s*90,\s*0\.78\)/);
  assert.match(focusBlock, /0 0 0 3px rgba\(197,\s*165,\s*90,\s*0\.18\)/);
  assert.match(placeholderBlock, /color:\s*rgba\(226,\s*232,\s*240,\s*0\.74\)/);
});

test('top status strip includes contextual labels for AQI, temperature, and HCMC time', () => {
  const dashboardSource = read('components/Dashboard.jsx');
  const appSource = read('App.jsx');

  assert.match(appSource, /weather=\{weather\}/);
  assert.match(dashboardSource, /dashboard-status-strip/);
  assert.match(dashboardSource, /<span className="status-label">AQI<\/span>/);
  assert.match(dashboardSource, /<span className="status-value">\{avgAqi\}<\/span>/);
  assert.match(dashboardSource, /Nhiệt độ/);
  assert.match(dashboardSource, /Giờ HCMC/);
  assert.match(dashboardSource, /toLocaleTimeString/);
  assert.match(dashboardSource, /temperature-chip/);
  assert.match(dashboardSource, /clock-value/);
  assert.match(dashboardSource, /weather\?\.temp/);
});

test('Agent personality chooser UI is removed from the chat component', () => {
  const agentSource = read('components/AgentChat.jsx');
  const agentCss = read('components/AgentChat.css');

  assert.doesNotMatch(agentSource, /persona-toggle|setPersonaMode|Chọn giọng chat|M\?t d\?y|Mất dạy|matday-mode/);
  assert.match(agentSource, /const personaMode = 'chill'/);
  assert.doesNotMatch(agentCss, /persona-toggle|matday-mode/);
});

test('mobile chrome is compact and Agent chat can collapse while preserving the mounted conversation state', () => {
  const appCss = read('App.css');
  const agentSource = read('components/AgentChat.jsx');
  const agentCss = read('components/AgentChat.css');

  assert.match(appCss, /@media \(max-width:\s*640px\)[\s\S]*--top-chrome-height:\s*58px/);
  assert.match(agentSource, /isCollapsed/);
  assert.match(agentSource, /aria-expanded=\{!isCollapsed\}/);
  assert.match(agentSource, /agent-collapse-toggle/);
  assert.match(agentCss, /\.agent-chat\.collapsed/);
  assert.match(agentCss, /\.agent-chat\.collapsed\s+\.agent-chat-log/);
  assert.doesNotMatch(agentSource, /isCollapsed\s*&&\s*null/);
});

test('Agent chat has a small launcher and bounded mobile bottom sheet affordances', () => {
  const agentSource = read('components/AgentChat.jsx');
  const agentCss = read('components/AgentChat.css');
  const appCss = read('App.css');
  const searchCss = read('components/SearchBar.css');
  const dashboardCss = read('components/Dashboard.css');

  assert.match(agentSource, /data-chat-state=\{chatState\}/);
  assert.match(agentSource, /data-pending=\{isLoading \? 'true' : 'false'\}/);
  assert.match(agentSource, /aria-label=\{isCollapsed \? 'Mở Agent' : 'Thu gọn Agent'\}/);
  assert.match(agentSource, /title=\{isCollapsed \? 'Mở Agent' : 'Thu gọn Agent'\}/);
  assert.match(agentSource, /\{isCollapsed \? 'Mở chat' : 'Thu gọn'\}/);

  assert.match(agentCss, /@media \(max-width:\s*760px\)[\s\S]*\.agent-chat:not\(\.collapsed\)[\s\S]*max-height:\s*min\(430px,\s*62dvh\)/);
  assert.match(agentCss, /\.agent-chat:not\(\.collapsed\)::before[\s\S]*width:\s*38px[\s\S]*border-radius:\s*999px/);
  assert.match(agentCss, /@media \(max-width:\s*760px\)[\s\S]*\.agent-chat-log[\s\S]*overflow-y:\s*auto[\s\S]*overscroll-behavior:\s*contain/);
  assert.match(agentCss, /@media \(max-width:\s*760px\)[\s\S]*\.agent-chat\.collapsed[\s\S]*width:\s*min\(148px,\s*calc\(100vw - 20px\)\)[\s\S]*height:\s*46px/);
  assert.match(agentCss, /\.agent-chat\.collapsed\s+\.token-pill[\s\S]*display:\s*none/);

  assert.match(searchCss, /@media \(max-width:\s*640px\)[\s\S]*width:\s*clamp\(158px,\s*calc\(100vw - 162px\),\s*218px\)/);
  assert.match(dashboardCss, /@media \(max-width:\s*640px\)[\s\S]*top:\s*6px[\s\S]*width:\s*142px/);
  assert.match(appCss, /@media \(max-width:\s*640px\)[\s\S]*\.location-controls[\s\S]*top:\s*44px/);
});

test('phone search and status bar uses one slim readable row', () => {
  const appCss = read('App.css');
  const searchCss = read('components/SearchBar.css');
  const dashboardCss = read('components/Dashboard.css');
  const dashboardSource = read('components/Dashboard.jsx');

  assert.match(appCss, /@media \(max-width:\s*640px\)[\s\S]*--top-chrome-height:\s*58px/);
  assert.match(searchCss, /@media \(max-width:\s*640px\)[\s\S]*top:\s*6px[\s\S]*width:\s*clamp\(158px,\s*calc\(100vw - 162px\),\s*218px\)/);
  assert.match(searchCss, /@media \(max-width:\s*640px\)[\s\S]*\.search-input-wrap[\s\S]*min-height:\s*34px/);
  assert.match(searchCss, /@media \(max-width:\s*640px\)[\s\S]*\.search-input-wrap input[\s\S]*font-size:\s*0\.78rem/);
  assert.match(dashboardCss, /@media \(max-width:\s*640px\)[\s\S]*\.dashboard[\s\S]*flex-wrap:\s*nowrap[\s\S]*width:\s*142px[\s\S]*min-height:\s*34px/);
  assert.match(dashboardCss, /@media \(max-width:\s*640px\)[\s\S]*\.dashboard-status-strip[\s\S]*flex-wrap:\s*nowrap/);
  assert.match(dashboardCss, /@media \(max-width:\s*640px\)[\s\S]*\.temperature-chip \.status-label,\s*\n\s*\.clock-prefix[\s\S]*display:\s*none/);
  assert.match(dashboardCss, /@media \(max-width:\s*640px\)[\s\S]*\.theme-toggle[\s\S]*display:\s*none/);
  assert.match(dashboardSource, /aria-label=\{currentTemp === null \? 'Nhiệt độ chưa có dữ liệu' : `Nhiệt độ \$\{currentTemp\}°C`\}/);
  assert.match(dashboardSource, /className="clock-value"/);
  assert.match(dashboardSource, /AQI/);
});

test('demo cleanup hides the bottom AQI risk panel and stale clear-journey helper copy', () => {
  const appSource = read('App.jsx');
  const mapSource = read('components/Map.jsx');
  const mapCss = read('components/Map.css');

  assert.doesNotMatch(mapSource, /import\s+Legend\s+from\s+['"]\.\/Legend['"]/);
  assert.doesNotMatch(mapSource, /<Legend\s*\/>/);
  assert.doesNotMatch(mapSource, /AQI Risk Layer/i);
  assert.doesNotMatch(mapCss, /\.legend-card|\.legend-title|\.legend-item/);

  assert.match(appSource, /Xóa hành trình hiện tại/);
  assert.match(appSource, /gpsStatus === 'error'/);
  assert.doesNotMatch(appSource, /Đi từ:/);
  assert.doesNotMatch(appSource, /đi từ ga metro|ga metro/i);
});

test('Agent collapse toggle is view-only and keeps Hermes request state mounted', () => {
  const appSource = read('App.jsx');
  const agentSource = read('components/AgentChat.jsx');
  const toggleMarkup = agentSource.match(/<button[\s\S]*?className="agent-collapse-toggle"[\s\S]*?<\/button>/)?.[0] || '';

  assert.match(appSource, /<AgentChat appContext=\{appContext\} toolCallbacks=\{toolCallbacks\} \/>/);
  assert.match(agentSource, /const \{ messages, sendMessage, isLoading, tokenEstimate, updateInitialGreeting \} = useHermes\(appContext, toolCallbacks, personaMode\)/);
  assert.match(toggleMarkup, /onClick=\{\(\) => setIsCollapsed\(\(current\) => !current\)\}/);
  assert.doesNotMatch(toggleMarkup, /setInput|sendMessage|updateInitialGreeting|useHermes|API_CONFIG|cliProxy|fetch/);
  assert.doesNotMatch(agentSource, /key=\{chatState\}|key=\{isCollapsed\}|useHermes\([^)]*isCollapsed/);
  assert.doesNotMatch(agentSource, /isCollapsed\s*\?\s*null|null\s*:\s*<form/);
});

test('mobile shell exposes GPS and manual origin-destination controls without auto-starting watchPosition', () => {
  const appSource = read('App.jsx');
  const mapSource = read('components/Map.jsx');

  assert.match(appSource, /startGpsWatch/);
  assert.match(appSource, /enableGpsOrigin/);
  assert.match(appSource, /Không gọi GPS nếu bạn chưa bật/);
  assert.match(appSource, /endpointMode/);
  assert.match(appSource, /setEndpointMode\('origin'\)/);
  assert.match(appSource, /setEndpointMode\('destination'\)/);
  assert.ok(appSource.lastIndexOf('startGpsWatch') > appSource.indexOf('enableGpsOrigin'));
  assert.match(mapSource, /onMapEndpointSelect/);
  assert.match(mapSource, /endpointMode/);
});

test('Agent search_places callback does not select, fly, or route before confirmation', () => {
  const appSource = read('App.jsx');
  const searchPlacesCallback = appSource.match(/async search_places\(args = \{\}\) \{([\s\S]*?)\n {4}\},\n {4}async get_route/)?.[1] || '';

  assert.ok(searchPlacesCallback);
  assert.doesNotMatch(searchPlacesCallback, /setSelectedPlace|setFlyToLocation|drawRoutes|runRouteCalculation|navigateMap/);
  assert.match(searchPlacesCallback, /return \{ \.\.\.result, places: categoryPlaces \}/);
});

test('popup and search endpoint selection clear stale route state without auto-routing', () => {
  const appSource = read('App.jsx');
  const selectPlaceCallback = appSource.match(/const handleSelectPlace = useCallback\(\(place\) => \{([\s\S]*?)\n {2}\}, \[/)?.[1] || '';
  const searchSelectCallback = appSource.match(/const handleSearchSelect = useCallback\(\(location\) => \{([\s\S]*?)\n {2}\}, \[/)?.[1] || '';

  assert.ok(selectPlaceCallback);
  assert.ok(searchSelectCallback);
  assert.match(selectPlaceCallback, /clearRouteState\(\)/);
  assert.match(searchSelectCallback, /clearRouteState\(\)/);
  assert.doesNotMatch(selectPlaceCallback, /drawRoutes|runRouteCalculation|handleRouteToPlace/);
  assert.doesNotMatch(searchSelectCallback, /drawRoutes|runRouteCalculation|handleRouteToPlace/);
});

test('route UI is a single estimated-cool card without fastest chooser copy', () => {
  const appSource = read('App.jsx');
  const appCss = read('App.css');
  const configSource = read('config.js');
  const routePanel = appSource.match(/route-candidates-panel[\s\S]*?<AgentChat/)?.[0] || '';

  assert.match(configSource, /DEFAULT_DEMO_DESTINATION/);
  assert.match(appSource, /candidateMode === 'cool' \? nextRoutes\.slice\(0, 1\)/);
  assert.doesNotMatch(routePanel, /Chọn tuyến đường|Tuyến nhanh nhất|Gợi ý tuyến nhanh|fastest/i);
  assert.match(routePanel, /Tuyến mát ước tính/);
  assert.match(cssBlock(appCss, '.route-candidates-panel'), /width:\s*min\(360px/);
  assert.match(cssBlock(appCss, '.route-candidate-card'), /display:\s*flex/);
  assert.doesNotMatch(cssBlock(appCss, '.route-candidates-list'), /repeat\(2/);
});

test('fresh app load keeps demo endpoints curated but inactive', () => {
  const appSource = read('App.jsx');
  const configSource = read('config.js');
  const placesSource = read('data/hcmPlaces.js');
  const initialManualDestination = appSource.match(/const \[manualDestination, setManualDestination\] = useState\(([^)]*)\)/)?.[1] || '';
  const initialManualOrigin = appSource.match(/const \[manualOrigin, setManualOrigin\] = useState\(([^)]*)\)/)?.[1] || '';

  assert.equal(initialManualOrigin, 'null');
  assert.equal(initialManualDestination, 'null');
  assert.doesNotMatch(appSource, /defaultDestinationPlace/);
  assert.match(configSource, /DEFAULT_DEMO_DESTINATION/);
  assert.match(placesSource, /dh-bach-khoa-ly-thuong-kiet/);
  assert.match(placesSource, /ga-metro-thao-dien/);
  assert.match(appSource, /createPlaceRegistry\(HCM_PLACES\)/);
});

test('manual journey controls expose explicit go, reset, delete, and cancel without automatic endpoint routing', () => {
  const appSource = read('App.jsx');
  const mapSource = read('components/Map.jsx');

  assert.match(appSource, /Xóa điểm đi/);
  assert.match(appSource, /Xóa điểm đến/);
  assert.match(appSource, /Xóa hành trình hiện tại/);
  assert.match(appSource, /Hủy chọn/);
  assert.match(appSource, /handleManualJourneyGo/);
  assert.match(appSource, /manual_journey_go/);
  assert.match(appSource, /useState\(null\)/);
  assert.match(appSource, /clearRouteState\(\)/);
  assert.match(mapSource, /if \(!role\) return/);
  assert.match(mapSource, /endpointModeRef\.current = null/);

  const routeRefreshEffect = appSource.match(/useEffect\(\(\) => \{[\s\S]*?runRouteCalculation[\s\S]*?\}, \[activeDestination, activeOrigin, runRouteCalculation\]\)/);
  assert.equal(routeRefreshEffect, null);
});

test('mobile manual selection guards distinguish deliberate taps from drag and zoom gestures', () => {
  const mapSource = read('components/Map.jsx');
  const appSource = read('App.jsx');

  assert.match(mapSource, /pointerGestureRef/);
  assert.match(mapSource, /dragstart/);
  assert.match(mapSource, /zoomstart/);
  assert.match(mapSource, /lastGestureEnd/);
  assert.match(mapSource, /performance\.now\(\) - gesture\.lastGestureEnd < 180/);
  assert.match(appSource, /setEndpointMode\(null\)/);
  assert.match(appSource, /Đang chọn điểm đi/);
  assert.match(appSource, /Đang chọn điểm đến/);
});

test('visible app chrome uses undecided generic naming only', () => {
  const appChrome = [
    read('../index.html'),
    read('App.jsx'),
    read('components/Dashboard.jsx'),
    read('components/SearchBar.jsx'),
    read('components/AgentChat.jsx'),
    read('components/Map.jsx'),
    read('components/PlacePopup.jsx'),
    read('hooks/useHermes.js'),
  ].join('\n');
  const agentSource = read('components/AgentChat.jsx');

  assert.doesNotMatch(appChrome, /Map Mát/);
  assert.match(agentSource, /<strong>Agent<\/strong>/);
  assert.doesNotMatch(agentSource, /Map Mát Agent|aria-label="Chat tác nhân/);
  assert.match(agentSource, /aria-label="Agent"/);
});

test('dashboard hit area does not intercept popup close controls', () => {
  const dashboardCss = read('components/Dashboard.css');
  const popupCss = read('components/Popup.css');
  const mapSource = read('components/Map.jsx');

  assert.match(cssBlock(dashboardCss, '.dashboard'), /pointer-events:\s*none/);
  assert.match(dashboardCss, /\.dashboard-actions\s*\{[^}]*pointer-events:\s*auto/s);
  assert.match(dashboardCss, /\.dashboard-status-strip\s*\{[^}]*pointer-events:\s*none/s);
  assert.ok(
    cssNumber(popupCss, '.custom-popup', 'z-index') > cssNumber(dashboardCss, '.dashboard', 'z-index'),
  );
  assert.match(mapSource, /STATION_POPUP_MIN_ANCHOR_Y\s*=\s*384/);
  assert.match(mapSource, /setPopupPosition\(clampStationPopupPosition\(point\)\)/);
});
