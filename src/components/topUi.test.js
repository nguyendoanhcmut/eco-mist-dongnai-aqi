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

test('top search is the highest app chrome control above the status strip', () => {
  const appSource = read('App.jsx');
  const searchCss = read('components/SearchBar.css');
  const dashboardCss = read('components/Dashboard.css');

  assert.ok(appSource.indexOf('<SearchBar') < appSource.indexOf('<Dashboard'));
  assert.equal(cssNumber(searchCss, '.search-bar', 'top'), 8);
  assert.equal(cssNumber(dashboardCss, '.dashboard', 'top'), 64);
  assert.ok(cssNumber(searchCss, '.search-bar', 'top') < cssNumber(dashboardCss, '.dashboard', 'top'));
  assert.match(searchCss, /z-index:\s*12/);
});

test('top status strip includes AQI, current time, and temperature', () => {
  const dashboardSource = read('components/Dashboard.jsx');
  const appSource = read('App.jsx');

  assert.match(appSource, /weather=\{weather\}/);
  assert.match(dashboardSource, /dashboard-status-strip/);
  assert.match(dashboardSource, /AQI \{avgAqi\}/);
  assert.match(dashboardSource, /toLocaleTimeString/);
  assert.match(dashboardSource, /temperature-chip/);
  assert.match(dashboardSource, /weather\?\.temp/);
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
