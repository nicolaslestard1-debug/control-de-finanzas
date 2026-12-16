const ONLINE_WAIT_MS = 4000;

// With the on-device cache, a Firestore write promise only settles once the
// server confirms it, which never happens offline. The change is already saved
// locally and shown on screen by then, so the UI must not wait for it.
export async function waitForWrite(write: Promise<void>, onLateError: (error: unknown) => void): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    write.catch(onLateError);
    return;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), ONLINE_WAIT_MS);
  });
  try {
    const result = await Promise.race([write.then(() => 'done' as const), timeout]);
    if (result === 'timeout') write.catch(onLateError);
  } finally {
    clearTimeout(timer);
  }
}
