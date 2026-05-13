export function startGpsWatch({
  geolocation = typeof navigator !== 'undefined' ? navigator.geolocation : null,
  onSuccess,
  onError,
  options = {
    enableHighAccuracy: true,
    maximumAge: 8000,
    timeout: 12000,
  },
} = {}) {
  if (!geolocation || typeof geolocation.watchPosition !== 'function') {
    const error = new Error('GPS/current location không khả dụng trong trình duyệt này.');
    onError?.(error);
    return { ok: false, error, watchId: null, stop() {} };
  }

  const success = (position) => onSuccess?.(position);
  const failure = (rawError) => {
    const message = rawError?.message || 'Không lấy được vị trí hiện tại.';
    const error = rawError instanceof Error ? rawError : new Error(message);
    error.code = rawError?.code;
    onError?.(error);
  };

  try {
    const watchId = geolocation.watchPosition(success, failure, options);
    return {
      ok: true,
      watchId,
      stop() {
        if (typeof geolocation.clearWatch === 'function') geolocation.clearWatch(watchId);
      },
    };
  } catch (rawError) {
    const error = rawError instanceof Error ? rawError : new Error(String(rawError));
    onError?.(error);
    return { ok: false, error, watchId: null, stop() {} };
  }
}

export function stopGpsWatch(watcherRefOrWatcher) {
  const watcher = watcherRefOrWatcher?.current ?? watcherRefOrWatcher;
  if (watcher && typeof watcher.stop === 'function') watcher.stop();
  if (watcherRefOrWatcher && Object.prototype.hasOwnProperty.call(watcherRefOrWatcher, 'current')) {
    watcherRefOrWatcher.current = null;
  }
  return null;
}
