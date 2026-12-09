// 가입 코드(TEAM_PASSWORD) 기반 간단 로그인 — 서명 쿠키
const crypto = require('crypto');

const COOKIE = 'ks_adsetup';
const DAYS = 30;

function secret() {
  return process.env.AUTH_SECRET || crypto.createHash('sha256')
    .update('ks-adsetup|' + (process.env.TEAM_PASSWORD || '')).digest('hex');
}
const sign = (s) => crypto.createHmac('sha256', secret()).update(s).digest('base64url');

function issue(res, name) {
  const payload = Buffer.from(JSON.stringify({ n: String(name || '').slice(0, 40), e: Date.now() + DAYS * 864e5 })).toString('base64url');
  const v = payload + '.' + sign(payload);
  res.setHeader('Set-Cookie', `${COOKIE}=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DAYS * 86400}`);
}

function clearCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
}

function readCookie(req) {
  const raw = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  if (!raw) return null;
  const [payload, sig] = raw.slice(COOKIE.length + 1).split('.');
  if (!payload || !sig) return null;
  const want = sign(payload);
  if (want.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  try {
    const p = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return p.e > Date.now() ? p : null;
  } catch { return null; }
}

/** 개인 계정: Vercel TEAM_USERS = "김대훈:6207, 홍길동:1234" (이름:개인 코드, 쉼표 구분) */
function users() {
  const m = new Map();
  String(process.env.TEAM_USERS || '').split(/[,\n;]/).forEach((x) => {
    const i = x.indexOf(':'); if (i < 1) return;
    const n = x.slice(0, i).normalize('NFC').trim(), c = x.slice(i + 1).trim();
    if (n && c) m.set(n, c);
  });
  return m;
}
const loginOn = () => !!(process.env.TEAM_PASSWORD || users().size);
/** 로그인 필요 여부: TEAM_PASSWORD·TEAM_USERS가 모두 비어 있으면 누구나 사용 */
function session(req) {
  if (!loginOn()) return { n: '', open: true };
  return readCookie(req);
}

// 앞뒤 공백·따옴표, 한글 조합 방식(NFC/NFD), 대소문자 차이는 무시하고 비교
function normCode(v) {
  return String(v || '').normalize('NFC').trim().replace(/^["'](.*)["']$/, '$1').trim().toLowerCase();
}
function same(x, y) {
  const a = crypto.createHash('sha256').update(normCode(x)).digest();
  const b = crypto.createHash('sha256').update(normCode(y)).digest();
  return crypto.timingSafeEqual(a, b);
}
/** 이름이 TEAM_USERS에 있으면 그 사람 개인 코드, 없으면 팀 공용 코드(TEAM_PASSWORD)로 확인 */
function checkLogin(name, pw) {
  const u = users().get(String(name || '').normalize('NFC').trim());
  if (u) return same(pw, u);
  return !!process.env.TEAM_PASSWORD && same(pw, process.env.TEAM_PASSWORD);
}
function checkPassword(pw) { return !!process.env.TEAM_PASSWORD && same(pw, process.env.TEAM_PASSWORD); }

function requireSession(req, res) {
  const s = session(req);
  if (!s) { res.status(401).json({ error: '로그인이 필요합니다.' }); return null; }
  return s;
}

module.exports = { issue, clearCookie, session, checkPassword, checkLogin, loginOn, requireSession };
