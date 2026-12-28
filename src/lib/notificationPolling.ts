/** Pause in background tabs. Refresh immediately on return, without overlapping polls. */
export function pollWhileVisible(refresh: (signal: AbortSignal) => Promise<void>) {
  let timer: ReturnType<typeof setTimeout>;
  let active: AbortController | undefined;
  function stop() {
    clearTimeout(timer);
    active?.abort();
    active = undefined;
  }
  async function poll() {
    const controller = new AbortController();
    active = controller;
    try {
      await refresh(controller.signal);
    } finally {
      if (active === controller) {
        active = undefined;
        timer = setTimeout(poll, 30000);
      }
    }
  }
  function changed() {
    stop();
    if (!document.hidden) void poll();
  }
  document.addEventListener('visibilitychange', changed);
  if (!document.hidden) timer = setTimeout(poll, 30000);
  return () => {
    document.removeEventListener('visibilitychange', changed);
    stop();
  };
}
