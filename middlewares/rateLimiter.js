const buckets = new Map();

// Pembersih berkala agar memori tidak menumpuk
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of buckets.entries()) {
    if (now > entry.resetAt) buckets.delete(key);
  }
}, 60 * 1000).unref();

function createRateLimiter({ windowMs, max, prefix, message }) {
  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${prefix}:${ip}`;
    const now = Date.now();
    let entry = buckets.get(key);

    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (entry.count > max) {
      const retrySec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      const pesan = message || `Terlalu banyak permintaan. Coba lagi dalam ${retrySec} detik.`;
      if (req.originalUrl.startsWith('/api')) {
        return res.status(429).json({
          status: 'error',
          pesan: [pesan],
          success: false,
          error: pesan,
        });
      }
      return res.status(429).send(pesan);
    }

    return next();
  };
}

module.exports = { createRateLimiter };
