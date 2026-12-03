const crypto = require('crypto');
const config = require('../config/config');

const COOKIE_NAME = 'kob_session';
const TTL_MS = 24 * 60 * 60 * 1000; // 24 jam

function toBase64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function fromBase64Url(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64').toString('utf8');
}

function signHmac(data) {
  return crypto
    .createHmac('sha256', config.sessionSecret)
    .update(data)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function signToken(userId) {
  const now = Date.now();
  const payload = toBase64Url(JSON.stringify({ uid: userId, iat: now, exp: now + TTL_MS }));
  const sig = signHmac(payload);
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!payload || !sig) return null;

  const expected = signHmac(payload);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const data = JSON.parse(fromBase64Url(payload));
    if (!data || !Number.isInteger(data.uid) || typeof data.exp !== 'number') return null;
    if (Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function parseCookies(header) {
  const out = {};
  if (typeof header !== 'string' || !header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function cookieFlags() {
  const flags = [`Path=/`, `HttpOnly`, `SameSite=Lax`];
  if (process.env.NODE_ENV === 'production') flags.push('Secure');
  return flags;
}

function setSessionCookie(res, userId) {
  const token = signToken(userId);
  const maxAge = Math.floor(TTL_MS / 1000);
  const flags = [...cookieFlags(), `Max-Age=${maxAge}`];
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(token)}; ${flags.join('; ')}`);
}

function clearSessionCookie(res) {
  const flags = [...cookieFlags(), `Max-Age=0`];
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; ${flags.join('; ')}`);
}

module.exports = {
  COOKIE_NAME,
  signToken,
  verifyToken,
  parseCookies,
  setSessionCookie,
  clearSessionCookie,
};
