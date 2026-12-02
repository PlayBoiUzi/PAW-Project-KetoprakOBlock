// Header keamanan dasar. CSP dipasang mode Report-Only: hanya melapor di console browser,
// tidak memblokir apa pun (halaman memakai script inline dan Tailwind CDN).
module.exports = (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy-Report-Only',
    "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.tailwindcss.com; " +
      "style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; " +
      "object-src 'none'; frame-ancestors 'none'"
  );
  next();
};
