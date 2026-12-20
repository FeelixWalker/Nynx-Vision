// Share concurrent reads across all desktop windows. Successful responses are
// never held back by a time cache; ntfy delivery is independent of this helper.
function createTrackerRequestCoordinator(request, now = Date.now) {
  const pending = new Map(), failures = new Map();
  return function read(key) {
    if (pending.has(key)) return pending.get(key);
    const failure = failures.get(key);
    if (failure && failure.until > now()) return Promise.reject(failure.error);
    failures.delete(key);
    const job = Promise.resolve().then(() => request(key)).catch(error => {
      // A failed source cannot supply newer data. Avoid repeated attempts from
      // separate windows, and respect a server-provided Retry-After deadline.
      const delay = error?.statusCode === 429 ? 60000 : 15000;
      failures.set(key, { error, until: Math.max(now() + delay, Number(error?.retryAtMs) || 0) });
      throw error;
    }).finally(() => pending.delete(key));
    pending.set(key, job);
    return job;
  };
}
function trackerHttpError(statusCode, retryAfter, now = Date.now()) {
  const error = new Error(`Tracker source returned ${statusCode || 'an error'}.`);
  error.statusCode = statusCode;
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const deadline = Number.isFinite(seconds) ? now + Math.max(0, seconds) * 1000 : Date.parse(retryAfter);
    if (Number.isFinite(deadline)) error.retryAtMs = deadline;
  }
  return error;
}
module.exports = { createTrackerRequestCoordinator, trackerHttpError };
