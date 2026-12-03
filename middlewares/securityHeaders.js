const crypto = require('crypto');

// Header keamanan aktif: CSP memakai nonce per-request untuk script inline
// sehingga script atau event handler suntikan (XSS) diblokir langsung oleh browser.
module.exports = (req, res, next) => {
  const nonce = crypto.randomBytes(16).toString('base64');
  res.locals.cspNonce = nonce;

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'self'; ` +
      `script-src 'self' 'nonce-${nonce}' https://cdn.tailwindcss.com; ` +
      `style-src 'self' 'unsafe-inline'; ` +
      `img-src 'self' data:; ` +
      `connect-src 'self'; ` +
      `form-action 'self'; ` +
      `base-uri 'self'; ` +
      `object-src 'none'; ` +
      `frame-ancestors 'none'`
  );
  next();
};
