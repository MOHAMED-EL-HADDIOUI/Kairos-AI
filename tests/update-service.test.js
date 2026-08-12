/**
 * Unit Tests for the Update Service + its IPC register.
 * The real electron-updater is never touched: a fake EventEmitter-based
 * updater is injected (same pattern as register-backup dependency injection).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventEmitter } from 'events';
import { createUpdateService } from '../src/main/update-service.js';
import registerUpdatesIpc from '../src/main/ipc/register-updates.js';

class FakeUpdater extends EventEmitter {
  constructor() {
    super();
    this.checkCalls = 0;
    this.downloadCalls = 0;
    this.installCalls = 0;
    this.checkImpl = async () => {};
    this.downloadImpl = async () => {};
  }

  async checkForUpdates() {
    this.checkCalls += 1;
    return this.checkImpl();
  }

  async downloadUpdate() {
    this.downloadCalls += 1;
    return this.downloadImpl();
  }

  quitAndInstall(isSilent, isForceRunAfter) {
    this.installCalls += 1;
    this.lastInstallArgs = [isSilent, isForceRunAfter];
  }
}

function makeService(options) {
  const updater = new FakeUpdater();
  const service = createUpdateService({ updater, logger: { error: () => {} }, ...options });
  return { updater, service };
}

/** In-memory ipcMain capture. */
function makeIpc() {
  const handlers = {};
  return {
    handle: (channel, fn) => {
      handlers[channel] = fn;
    },
    invoke: (channel, ...args) => handlers[channel]({ sender: { id: 'win1' } }, ...args),
  };
}

function makeSession(isAuthed) {
  return () => (isAuthed ? 'user-1' : null);
}

describe('UpdateService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is inactive (dev) without an updater', async () => {
    const service = createUpdateService({});
    const st = service.getStatus();
    expect(st.active).toBe(false);
    expect(st.status).toBe('idle');
    const res = await service.checkForUpdates({ manual: true });
    expect(res).toEqual({ ok: false, error: 'inactive', dev: true });
  });

  it('is active with an updater and checks', async () => {
    const { updater, service } = makeService();
    expect(service.getStatus().active).toBe(true);
    const checking = [];
    service.on('checking', (p) => checking.push(p));
    const res = await service.checkForUpdates({ manual: true });
    expect(res).toEqual({ ok: true });
    expect(updater.checkCalls).toBe(1);
    expect(checking).toEqual([{ manual: true }]);
  });

  it('transitions to available and emits the version on update-available', async () => {
    const { updater, service } = makeService();
    const events = [];
    service.on('update:event', (e) => events.push(e));
    const checking = service.checkForUpdates({ manual: true });
    updater.emit('update-available', { version: '2.1.0' });
    await checking;
    expect(service.getStatus()).toMatchObject({ status: 'available', version: '2.1.0' });
    expect(events).toContainEqual({ type: 'update-available', version: '2.1.0' });
    expect(events.map((e) => e.type)).toContain('checking');
  });

  it('tracks download progress and completion', async () => {
    const { updater, service } = makeService();
    const events = [];
    service.on('download-progress', (p) => events.push(p));
    await service.checkForUpdates({ manual: true });
    updater.emit('update-available', { version: '1.2.0' });
    const dl = service.downloadUpdate();
    updater.emit('download-progress', { percent: 42 });
    updater.emit('update-downloaded', { version: '1.2.0' });
    await dl;
    expect(service.getStatus()).toMatchObject({
      status: 'downloaded',
      downloadedVersion: '1.2.0',
    });
    expect(events).toContainEqual({ percent: 42 });
  });

  it('refuses to download before an update is available', async () => {
    const { updater, service } = makeService();
    await service.checkForUpdates({ manual: true });
    const res = await service.downloadUpdate();
    expect(res).toEqual({ ok: false, error: 'not-available' });
    expect(updater.downloadCalls).toBe(0);
  });

  it('downloads once available', async () => {
    const { updater, service } = makeService();
    await service.checkForUpdates({ manual: true });
    updater.emit('update-available', { version: '9.9.9' });
    const res = await service.downloadUpdate();
    expect(res).toEqual({ ok: true });
    expect(updater.downloadCalls).toBe(1);
  });

  it('only installs a downloaded update, forcing the relaunch', async () => {
    const { updater, service } = makeService();
    await service.checkForUpdates({ manual: true });
    expect(await service.quitAndInstall()).toEqual({ ok: false, error: 'not-downloaded' });
    updater.emit('update-available', { version: '1.0.1' });
    await service.downloadUpdate();
    updater.emit('update-downloaded', { version: '1.0.1' });
    const res = service.quitAndInstall();
    expect(res).toEqual({ ok: true });
    expect(updater.installCalls).toBe(1);
    expect(updater.lastInstallArgs).toEqual([false, true]);
    expect(service.getStatus().status).toBe('installing');
  });

  it('throttles non-manual checks inside the interval', async () => {
    const { updater, service } = makeService();
    await service.checkForUpdates({ manual: false });
    const res = await service.checkForUpdates({ manual: false });
    expect(res).toEqual({ ok: false, error: 'throttled' });
    expect(updater.checkCalls).toBe(1);
    const manual = await service.checkForUpdates({ manual: true });
    expect(manual).toEqual({ ok: true });
    expect(updater.checkCalls).toBe(2);
  });

  it('refuses overlapping checks while one is in flight', async () => {
    let release;
    const { service } = makeService();
    const { updater } = { updater: null };
    void updater;
    const pause = new Promise((resolve) => {
      release = resolve;
    });
    const customService = createUpdateService({
      updater: Object.assign(new FakeUpdater(), {
        checkImpl: () => pause,
      }),
      logger: { error: () => {} },
    });
    const first = customService.checkForUpdates({ manual: true });
    const second = await customService.checkForUpdates({ manual: true });
    expect(second).toEqual({ ok: false, error: 'already-in-progress' });
    release();
    await first;
    const third = await customService.checkForUpdates({ manual: true });
    expect(third).toEqual({ ok: true });
    expect(service).toBeDefined();
  });

  it('surfaces updater errors and resets to idle', async () => {
    const { updater, service } = makeService();
    updater.checkImpl = async () => {
      throw new Error('network down');
    };
    const errors = [];
    service.on('error', (e) => errors.push(e));
    const res = await service.checkForUpdates({ manual: true });
    expect(res).toEqual({ ok: false, error: 'network down' });
    expect(service.getStatus().status).toBe('idle');
    expect(errors).toHaveLength(1);
  });

  it('runs periodic checks after start() and stops on stop()', async () => {
    vi.useFakeTimers();
    const { updater, service } = makeService({ checkIntervalMs: 60000 });
    service.start();
    expect(updater.checkCalls).toBe(0);
    await vi.advanceTimersByTimeAsync(61000);
    expect(updater.checkCalls).toBe(1);
    service.stop();
    await vi.advanceTimersByTimeAsync(120000);
    expect(updater.checkCalls).toBe(1);
  });

  it('never starts the timer when inactive', async () => {
    vi.useFakeTimers();
    const service = createUpdateService({ logger: { error: () => {} } });
    service.start();
    await vi.advanceTimersByTimeAsync(10000000);
    expect(service.getStatus().status).toBe('idle');
  });
});

describe('registerUpdatesIpc', () => {
  beforeEach(() => {
    delete globalThis.__kairosUpdateIpcRegistry;
  });

  function setup({ authed = true } = {}) {
    const ipc = makeIpc();
    const { updater, service } = makeService();
    const wins = [];
    const win = { isDestroyed: () => false, webContents: { send: vi.fn() } };
    wins.push(win);
    const reg = registerUpdatesIpc({
      ipcMain: ipc,
      updates: service,
      sessionUserId: makeSession(authed),
      getWindow: () => win,
    });
    return { ipc, updater, service, win, reg };
  }

  it('registers the four update channels', () => {
    const { service } = makeService();
    const registered = [];
    const probe = {
      handle: (channel) => registered.push(channel),
    };
    registerUpdatesIpc({ ipcMain: probe, updates: service, sessionUserId: () => null });
    expect(registered.sort()).toEqual([
      'update:check',
      'update:download',
      'update:getStatus',
      'update:install',
    ]);
  });

  it('update:check forwards manual flag', async () => {
    const { ipc, service } = setup();
    const res = await ipc.invoke('update:check', true);
    expect(res).toEqual({ ok: true });
    // Faux updater never emits a result: the service settles back to idle.
    expect(service.getStatus().status).toBe('idle');
  });

  it('update:getStatus returns the service state', async () => {
    const { ipc, service } = setup();
    const res = await ipc.invoke('update:getStatus');
    expect(res).toEqual(service.getStatus());
  });

  it('update:download requires a session', async () => {
    const { ipc, updater } = setup({ authed: false });
    const res = await ipc.invoke('update:download');
    expect(res).toEqual({ ok: false, error: 'Not authenticated' });
    expect(updater.downloadCalls).toBe(0);
  });

  it('update:download downloads when available', async () => {
    const { ipc, updater, service } = setup();
    await service.checkForUpdates({ manual: true });
    updater.emit('update-available', { version: '3.0.0' });
    const res = await ipc.invoke('update:download');
    expect(res).toEqual({ ok: true });
    expect(updater.downloadCalls).toBe(1);
  });

  it('update:install requires a session', async () => {
    const { ipc, updater } = setup({ authed: false });
    const res = await ipc.invoke('update:install');
    expect(res).toEqual({ ok: false, error: 'Not authenticated' });
    expect(updater.installCalls).toBe(0);
  });

  it('update:install only after download', async () => {
    const { ipc, updater, service } = setup();
    await service.checkForUpdates({ manual: true });
    updater.emit('update-available', { version: '3.1.0' });
    await service.downloadUpdate();
    updater.emit('update-downloaded', { version: '3.1.0' });
    const res = await ipc.invoke('update:install');
    expect(res).toEqual({ ok: true });
  });

  it('relays service events to the window', async () => {
    const { ipc, updater, service, win } = setup();
    await service.checkForUpdates({ manual: true });
    updater.emit('update-available', { version: '4.0.0' });
    expect(win.webContents.send).toHaveBeenCalledWith('update:event', {
      type: 'update-available',
      version: '4.0.0',
    });
    updater.emit('download-progress', { percent: 10 });
    expect(win.webContents.send).toHaveBeenCalledWith('update:event', {
      type: 'download-progress',
      percent: 10,
    });
    void ipc;
  });

  it('detach unsubscribes the window relay', async () => {
    const { updater, service, win, reg } = setup();
    await service.checkForUpdates({ manual: true });
    updater.emit('update-available', { version: '4.0.1' });
    expect(win.webContents.send).toHaveBeenCalled();
    reg.detach();
    win.webContents.send.mockClear();
    updater.emit('update-available', { version: '5.0.0' });
    expect(win.webContents.send).not.toHaveBeenCalled();
  });
});