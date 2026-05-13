function samePlace(first, second) {
  if (!first || !second) return false;
  if (first.id && second.id && String(first.id) === String(second.id)) return true;
  return Math.abs(Number(first.lat) - Number(second.lat)) < 0.00001
    && Math.abs(Number(first.lng) - Number(second.lng)) < 0.00001;
}

export const JOURNEY_STORAGE_KEYS = Object.freeze([
  'mapmat_current_journey',
  'mapmat_current_route',
  'mapmat_route_candidates',
  'mapmat_manual_origin',
  'mapmat_manual_destination',
  'mapmat_selected_place',
  'mapmat_active_endpoints',
]);

export function clearPersistedJourneyStorage(storage) {
  if (!storage || typeof storage.removeItem !== 'function') return [];
  const removedKeys = [];
  JOURNEY_STORAGE_KEYS.forEach((key) => {
    try {
      storage.removeItem(key);
      removedKeys.push(key);
    } catch {
      // Storage access can fail in restricted browser modes; in-memory reset still succeeds.
    }
  });
  return removedKeys;
}

export function clearJourneyRouteState(state = {}) {
  return {
    ...state,
    routes: [],
    routeCandidates: [],
    lastRoutedEndpoint: null,
    endpointRouteRefreshKey: '',
  };
}

export function selectManualEndpoint(state = {}, place = {}) {
  if (!place) return clearJourneyRouteState(state);
  const role = place.role === 'origin' ? 'origin' : 'destination';
  const nextState = clearJourneyRouteState({
    ...state,
    endpointMode: null,
    selectedPlace: role === 'destination' ? place : state.selectedPlace ?? null,
    manualOrigin: role === 'origin' ? place : state.manualOrigin ?? null,
    manualDestination: role === 'destination' ? place : state.manualDestination ?? null,
  });
  return nextState;
}

export function removeManualEndpoint(state = {}, role = 'destination') {
  const normalizedRole = role === 'origin' ? 'origin' : 'destination';
  const removingDestination = normalizedRole === 'destination';
  const manualDestination = removingDestination ? null : state.manualDestination ?? null;
  const manualOrigin = normalizedRole === 'origin' ? null : state.manualOrigin ?? null;
  const selectedPlace = removingDestination && samePlace(state.selectedPlace, state.manualDestination)
    ? null
    : state.selectedPlace ?? null;

  return clearJourneyRouteState({
    ...state,
    endpointMode: null,
    manualOrigin,
    manualDestination,
    selectedPlace,
  });
}

export function clearCurrentJourney(state = {}) {
  return clearJourneyRouteState({
    ...state,
    endpointMode: null,
    manualOrigin: null,
    manualDestination: null,
    selectedPlace: null,
  });
}

export function canPlanJourney(origin, destination) {
  return Boolean(
    origin
    && destination
    && Number.isFinite(Number(origin.lat))
    && Number.isFinite(Number(origin.lng))
    && Number.isFinite(Number(destination.lat))
    && Number.isFinite(Number(destination.lng)),
  );
}
