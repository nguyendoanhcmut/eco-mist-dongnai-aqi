import { HCM_PLACES } from '../data/hcmPlaces.js';

const TARGET_IDS = Object.freeze({
  metroThaoDien: 'ga-metro-thao-dien',
  hcmutLyThuongKiet: 'dh-bach-khoa-ly-thuong-kiet',
});

const HIGH_PRIORITY_ALIASES = Object.freeze([
  {
    id: TARGET_IDS.metroThaoDien,
    role: 'origin',
    aliases: [
      'ga metro thao dien',
      'metro thao dien',
      'thao dien metro',
      'thao dien station',
      'metro station thao dien',
      'ga thao dien',
      'station thao dien',
    ],
  },
  {
    id: TARGET_IDS.hcmutLyThuongKiet,
    role: 'destination',
    aliases: [
      'dh bach khoa',
      'dai hoc bach khoa',
      'truong dai hoc bach khoa',
      'bach khoa',
      'hcmut',
      'ho chi minh university of technology',
      'hcm university of technology',
      'bach khoa university',
      'bach khoa ly thuong kiet',
      'dai hoc bach khoa ly thuong kiet',
    ],
  },
]);

export function normalizeCuratedAliasText(value = '') {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\b(?:tp hcm|tphcm|thanh pho ho chi minh|co so|ly thuong kiet)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function curatedPlaceById(id) {
  return HCM_PLACES.find((place) => place.id === id) || null;
}

function aliasMatchesText(alias, text) {
  if (!alias || !text) return false;
  if (text.includes(alias)) return true;
  if (alias.includes(text) && text.length >= 4) return true;
  return false;
}

function aliasMatchScore(alias, text) {
  if (!aliasMatchesText(alias, text)) return 0;
  if (alias === text) return 1000 + alias.length;
  if (text.includes(alias)) return 500 + alias.length;
  return 100 + text.length;
}

function matchTargets(text = '') {
  const normalizedText = normalizeCuratedAliasText(text);
  if (!normalizedText) return [];

  return HIGH_PRIORITY_ALIASES
    .map((target) => {
      const score = Math.max(...target.aliases.map((alias) => aliasMatchScore(alias, normalizedText)));
      return score > 0 ? { target, score, place: curatedPlaceById(target.id) } : null;
    })
    .filter((match) => match?.place)
    .sort((first, second) => second.score - first.score);
}

export function resolveCuratedAlias(text = '', { role = null } = {}) {
  const matches = matchTargets(text).filter((match) => !role || match.target.role === role);
  return matches[0]?.place || null;
}

export function findCuratedAliasMatches(text = '') {
  return matchTargets(text).map((match) => match.place);
}

export function resolveCuratedRouteAliases(text = '') {
  const matches = matchTargets(text);
  const origin = matches.find((match) => match.target.role === 'origin')?.place || null;
  const destination = matches.find((match) => match.target.role === 'destination')?.place || null;

  return {
    origin,
    destination,
    usedCuratedFastPath: Boolean(origin || destination),
  };
}

export function isHighPriorityCuratedAlias(text = '') {
  return matchTargets(text).length > 0;
}
