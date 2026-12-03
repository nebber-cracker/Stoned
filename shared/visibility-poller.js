/**
 * Visibility-aware poller that pauses when the browser tab is hidden, runs an
 * immediate debounced sync when returning to the tab, and prevents overlapping
 * requests by scheduling the next tick only after the current task finishes.
 *
 * @param {() => (void | Promise<void>)} task
 * @param {object} [options]
 * @param {number} [options.intervalMs=45000]
 * @param {number} [options.resumeCooldownMs=5000]
 * @param {boolean} [options.runOnResume=true]
 * @param {boolean} [options.runImmediately=true]
 */
export function createVisibilityPoller(task, {
  intervalMs = 45000,
  resumeCooldownMs = 5000,
  runOnResume = true,
  runImmediately = true,
} = {}) {
  let timer = null;
  let running = false;
  let active = false;
  let lastRunAt = 0;
  let listenersAttached = false;

  async function execute() {
    if (running) return;
    running = true;
    lastRunAt = Date.now();
    try {
      await task();
    } catch {
      // Caller handles errors inside task
    } finally {
      running = false;
    }
  }

  function clearTimer() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function scheduleNext() {
    clearTimer();
    if (!active || document.hidden) return;
    timer = setTimeout(async () => {
      if (!active || document.hidden) return;
      await execute();
      scheduleNext();
    }, intervalMs);
  }

  function handleResume() {
    if (!active || document.hidden) return;
    if (runOnResume && Date.now() - lastRunAt >= resumeCooldownMs) {
      execute().then(() => scheduleNext());
    } else {
      scheduleNext();
    }
  }

  function onVisibilityChange() {
    if (document.hidden) {
      clearTimer();
    } else {
      handleResume();
    }
  }

  function onFocus() {
    handleResume();
  }

  function start() {
    active = true;
    if (!listenersAttached) {
      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('focus', onFocus);
      listenersAttached = true;
    }
    if (!document.hidden && runImmediately) {
      execute().then(() => scheduleNext());
    } else {
      scheduleNext();
    }
  }

  function stop() {
    active = false;
    clearTimer();
    if (listenersAttached) {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
      listenersAttached = false;
    }
  }

  return { start, stop, trigger: execute };
}
