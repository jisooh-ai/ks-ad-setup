// 공통 HTTP · 환경 변수 도우미 (인입 DB 원장 lib/ads.js 와 같은 규칙)
// 키·토큰은 Vercel 환경 변수에만 둡니다. 연결 2·3번은 이름 끝에 _2, _3 (예: META_ACCESS_TOKEN_2)
const { AsyncLocalStorage } = require('async_hooks');

class AdError extends Error {
  constructor(msg, status) { super(msg); this.name = 'AdError'; this.status = status || 400; }
}

const ctx = new AsyncLocalStorage();
const store = () => ctx.getStore() || {};
const env = (k) => {
  const c = store().conn || '';
  if (c) { const v = String(process.env[k + '_' + c] || '').trim(); if (v) return v; }
  return String(process.env[k] || '').trim();
};
/** conn: 연결 번호, dry: true 면 매체에 보내지 않고 보낼 요청만 기록 */
const withCtx = (o, fn) => ctx.run(Object.assign({ conn: '', dry: false, calls: [] }, o), fn);
const short = (s) => String(s || '').replace(/\s+/g, ' ').slice(0, 300);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 토큰·서명은 기록에 남기지 않음
function redactUrl(u) { return String(u).replace(/(access_token|client_secret|refresh_token)=[^&]+/g, '$1=***'); }

async function http(url, opt = {}, ms = 25000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, Object.assign({}, opt, { signal: ac.signal }));
    const text = await r.text();
    let j = null; try { j = JSON.parse(text); } catch { /* 본문이 JSON이 아님 */ }
    return { ok: r.ok, status: r.status, j, text };
  } catch (e) {
    throw new AdError(e.name === 'AbortError' ? '매체 응답 시간 초과 — 등록 여부를 매체 화면에서 확인한 뒤 다시 시도하세요.' : '매체 연결 실패: ' + e.message, 502);
  } finally { clearTimeout(t); }
}

/**
 * 쓰기 요청. 미리보기(dry)면 실제로 보내지 않고 요청 내용만 calls 에 남기고 fake 를 돌려줌.
 * 읽기(GET)는 미리보기에서도 실제로 조회하지 않음 → fake 사용.
 */
async function send(label, method, url, { headers, body, form, fake } = {}) {
  const s = store();
  const rec = { label, method, url: redactUrl(url), body: body !== undefined ? body : (form || undefined) };
  if (s.calls) s.calls.push(rec);
  if (s.dry) return { ok: true, status: 200, j: typeof fake === 'function' ? fake() : (fake === undefined ? {} : fake), text: '', dry: true };
  const opt = { method, headers: Object.assign({}, headers) };
  if (body !== undefined) { opt.body = JSON.stringify(body); opt.headers['content-type'] = 'application/json; charset=UTF-8'; }
  if (form) { opt.body = new URLSearchParams(form); opt.headers['content-type'] = 'application/x-www-form-urlencoded'; }
  const r = await http(url, opt);
  rec.status = r.status;
  return r;
}

module.exports = { AdError, env, withCtx, store, short, sleep, http, send };
