// Kairos AI - Update Service
// Wraps electron-updater behind an injectable, event-driven API so it stays
// testable without touching the real updater (never active in dev/unpackaged
// builds: electron-updater's own isUpdaterActive() already returns false).
const { EventEmitter } = require('events');

const DEFAULT_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000; // 4h silent background checks

function createUpdateService({
  updater = null,
  checkIntervalMs = DEFAULT_CHECK_INTERVAL_MS,
  logger = console,
} = {}) {
  const events = new EventEmitter();
  let timer = null;
  let lastCheckAt = 0;

  const state = {
    status: 'idle', // idle|checking|available|downloading|downloaded|installing
    version: null,
    downloadedVersion: null,
    progress: 0,
    error: null,
    active: !!(updater && typeof updater.checkForUpdates === 'function'),
  };

  const setState = (patch) => {
    Object.assign(state, patch);
    return state;
  };

  const emit = (type, payload) => {
    if (state.active) {
      events.emit(type, payload || {});
      events.emit('update:event', { type, ...(payload || {}) });
    }
  };

  const handleError = (error) => {
    const message = (error && error.message) || String(error);
    setState({ status: 'idle', error: message });
    logger.error('[Update] error:', message);
    emit('error', { message });
  };

  const bindUpdaterEvents = () => {
    if (!state.active) return;
    updater.on('update-available', (info) => {
      setState({ status: 'available', version: (info && info.version) || null, error: null });
      emit('update-available', { version: state.version });
    });
    updater.on('update-not-available', () => {
      setState({ status: 'idle', error: null });
      emit('update-not-available', {});
    });
    updater.on('download-progress', (progress) => {
      const percent = Math.round((progress && progress.percent) || 0);
      setState({ status: 'downloading', progress: percent });
      emit('download-progress', { percent });
    });
    updater.on('update-downloaded', (info) => {
      setState({
        status: 'downloaded',
        downloadedVersion: (info && info.version) || state.version,
        progress: 100,
      });
      emit('update-downloaded', { version: state.downloadedVersion });
    });
    updater.on('error', handleError);
  };

  const checkForUpdates = async ({ manual = false } = {}) => {
    // Throttle: never run two checks at once; a manual check bypasses the
    // cooldown but still refuses to overlap an in-flight operation.
    if (['checking', 'downloading', 'installing'].includes(state.status)) {
      return { ok: false, error: 'already-in-progress' };
    }
    if (!state.active) {
      setState({ status: 'idle' });
      return { ok: false, error: 'inactive', dev: true };
    }
    const now = Date.now();
    if (!manual && now - lastCheckAt < checkIntervalMs) {
      return { ok: false, error: 'throttled' };
    }
    lastCheckAt = now;
    setState({ status: 'checking', error: null });
    emit('checking', { manual });
    try {
      await updater.checkForUpdates();
      if (state.status === 'checking') setState({ status: 'idle' });
      return { ok: true };
    } catch (error) {
      handleError(error);
      return { ok: false, error: (error && error.message) || String(error) };
    }
  };

  const downloadUpdate = async () => {
    if (!state.active) return { ok: false, error: 'inactive', dev: true };
    if (state.status !== 'available') {
      return { ok: false, error: 'not-available' };
    }
    setState({ status: 'downloading', error: null });
    try {
      await updater.downloadUpdate();
      return { ok: true };
    } catch (error) {
      handleError(error);
      return { ok: false, error: (error && error.message) || String(error) };
    }
  };

  const quitAndInstall = () => {
    if (!state.active) return { ok: false, error: 'inactive', dev: true };
    if (state.status !== 'downloaded') {
      return { ok: false, error: 'not-downloaded' };
    }
    setState({ status: 'installing' });
    try {
      updater.quitAndInstall(false, true);
      return { ok: true };
    } catch (error) {
      handleError(error);
      return { ok: false, error: (error && error.message) || String(error) };
    }
  };

  const getStatus = () => ({ ...state });

  const start = () => {
    if (!state.active || timer) return;
    timer = setInterval(() => {
      checkForUpdates({ manual: false }).catch(() => {});
    }, checkIntervalMs);
    if (timer.unref) timer.unref();
  };

  const stop = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    events.removeAllListeners();
  };

  // Listeners are attached at creation so events are never lost before
  // start(); start() only schedules the periodic checks.
  bindUpdaterEvents();

  return {
    checkForUpdates,
    downloadUpdate,
    quitAndInstall,
    getStatus,
    on: (type, cb) => events.on(type, cb),
    off: (type, cb) => events.off(type, cb),
    start,
    stop,
  };
}

module.exports = { createUpdateService, DEFAULT_CHECK_INTERVAL_MS };

module.exports = { createUpdateService, DEFAULT_CHECK_INTERVAL_MS };
