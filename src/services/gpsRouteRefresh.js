export const GPS_ROUTE_REFRESH_DEBOUNCE_MS = 700;
export const GPS_ROUTE_REFRESH_MIN_MOVEMENT_METERS = 15;

const EARTH_RADIUS_METERS = 6371000;

function isFiniteCoordinate(value) {
  return Number.isFinite(Number(value));
}

function toRadians(value) {
  return Number(value) * (Math.PI / 180);
}

export function distanceMeters(first = {}, second = {}) {
  if (!isFiniteCoordinate(first.lat)
    || !isFiniteCoordinate(first.lng)
    || !isFiniteCoordinate(second.lat)
    || !isFiniteCoordinate(second.lng)) {
    return Number.POSITIVE_INFINITY;
  }

  const firstLat = toRadians(first.lat);
  const secondLat = toRadians(second.lat);
  const deltaLat = toRadians(Number(second.lat) - Number(first.lat));
  const deltaLng = toRadians(Number(second.lng) - Number(first.lng));
  const a = Math.sin(deltaLat / 2) ** 2
    + Math.cos(firstLat) * Math.cos(secondLat) * Math.sin(deltaLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function shouldRefreshGpsActiveRoute({
  gpsPlace,
  routeMeta,
  routeCount = 0,
  minMovementMeters = GPS_ROUTE_REFRESH_MIN_MOVEMENT_METERS,
} = {}) {
  if (!gpsPlace || gpsPlace.source !== 'gps') {
    return { shouldRefresh: false, reason: 'gps_inactive' };
  }

  if (!routeCount) {
    return { shouldRefresh: false, reason: 'no_active_route' };
  }

  if (!routeMeta || routeMeta.originSource !== 'gps') {
    return { shouldRefresh: false, reason: 'route_origin_not_gps' };
  }

  if (!isFiniteCoordinate(routeMeta.toLat) || !isFiniteCoordinate(routeMeta.toLng)) {
    return { shouldRefresh: false, reason: 'missing_destination' };
  }

  const movementMeters = distanceMeters(
    { lat: routeMeta.fromLat, lng: routeMeta.fromLng },
    { lat: gpsPlace.lat, lng: gpsPlace.lng },
  );

  if (movementMeters < minMovementMeters) {
    return { shouldRefresh: false, reason: 'movement_below_threshold', movementMeters };
  }

  return { shouldRefresh: true, reason: 'gps_origin_moved', movementMeters };
}

export function createDebouncedGpsRouteRefresh({
  debounceMs = GPS_ROUTE_REFRESH_DEBOUNCE_MS,
  minMovementMeters = GPS_ROUTE_REFRESH_MIN_MOVEMENT_METERS,
  setTimeoutFn = globalThis.setTimeout,
  clearTimeoutFn = globalThis.clearTimeout,
} = {}) {
  let pendingTimer = null;

  function cancel() {
    if (pendingTimer !== null && typeof clearTimeoutFn === 'function') {
      clearTimeoutFn(pendingTimer);
    }
    pendingTimer = null;
  }

  function schedule({
    gpsPlace,
    routeMeta,
    routeCount = 0,
    refresh,
    onScheduled,
    onSkipped,
  } = {}) {
    const plan = shouldRefreshGpsActiveRoute({
      gpsPlace,
      routeMeta,
      routeCount,
      minMovementMeters,
    });

    if (!plan.shouldRefresh) {
      onSkipped?.(plan);
      return plan;
    }

    cancel();
    const request = {
      fromLat: Number(gpsPlace.lat),
      fromLng: Number(gpsPlace.lng),
      toLat: Number(routeMeta.toLat),
      toLng: Number(routeMeta.toLng),
      preference: routeMeta.preference || 'coolest',
      candidateMode: routeMeta.candidateMode || 'cool',
      originSource: 'gps',
      movementMeters: plan.movementMeters,
    };

    pendingTimer = setTimeoutFn(() => {
      pendingTimer = null;
      refresh?.(request);
    }, debounceMs);

    onScheduled?.({ ...plan, request, debounceMs });
    return { ...plan, request, debounceMs };
  }

  return {
    schedule,
    cancel,
  };
}
