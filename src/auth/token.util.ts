import { createHmac, randomBytes } from 'crypto';

// 轻量登录态：HMAC-SHA256 签名的 JSON token（base64url.payload.signature）
// 仅服务端持有密钥；密钥来自 AUTH_TOKEN_SECRET

const b64u = (buf: Buffer | string) =>
  Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const b64uDecode = (s: string) =>
  Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

export function signToken(payload: object, secret: string, ttlSec = 30 * 24 * 3600): string {
  const body = b64u(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec, nonce: randomBytes(8).toString('hex') }));
  const sig = b64u(createHmac('sha256', secret).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyToken(token: string, secret: string): any | null {
  const idx = token.lastIndexOf('.');
  if (idx <= 0) return null;
  const body = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expect = b64u(createHmac('sha256', secret).update(body).digest());
  if (sig !== expect) return null;
  try {
    const payload = JSON.parse(b64uDecode(body).toString());
    if (!payload.exp || payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}
