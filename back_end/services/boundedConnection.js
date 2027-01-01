// A timed-out acquisition may still resolve later. Release that connection
// rather than leaking it or running a delayed history insert after the deadline.
export function acquireBoundedConnection(pool, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    let expired = false;
    const timer = setTimeout(() => { expired = true; reject(new Error('Activity connection timeout')); }, timeoutMs);
    pool.getConnection().then(connection => {
      clearTimeout(timer);
      if (expired) connection.release();
      else resolve(connection);
    }, error => { clearTimeout(timer); reject(error); });
  });
}
