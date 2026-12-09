// 접속 허용 IP — 사무실 IP에서만 사이트·API 사용
// Vercel 환경 변수 ALLOWED_IPS 로 바꿀 수 있음 (쉼표로 여러 개, '*' = 제한 없음). 비어 있으면 기본값 사용
const DEFAULT_ALLOWED = '112.223.9.20';
function allowedList() {
  const v = String(process.env.ALLOWED_IPS || DEFAULT_ALLOWED).trim();
  return v.split(',').map((x) => x.trim()).filter(Boolean);
}
function clientIp(req) {
  const h = req.headers || {};
  const real = String(h['x-real-ip'] || '').trim();
  if (real) return real;
  return String(h['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || '';
}
function norm(ip) { return String(ip || '').replace(/^::ffff:/, ''); }
function isAllowed(req) {
  const list = allowedList();
  if (list.includes('*')) return true;
  return list.includes(norm(clientIp(req)));
}
module.exports = { isAllowed, clientIp, allowedList, DEFAULT_ALLOWED };
