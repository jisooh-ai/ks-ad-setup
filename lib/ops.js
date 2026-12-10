// 매체 작업 등록부 + 실행 안전장치
const { AdError, withCtx } = require('./http');
const naver = require('./media/naver');
const meta = require('./media/meta');
const { kakaokw, kakao } = require('./media/kakao');

const MEDIA = { naver, meta, kakaokw, kakao };
const envv = (k) => String(process.env[k] || '').trim();
const list = (k) => envv(k).split(/[,\n;]/).map((x) => x.trim()).filter(Boolean);

/** 실제 등록 허용 여부 — SETUP_LIVE=1 일 때만 매체에 보냄. 그 전에는 미리보기만 */
const liveOn = () => /^(1|true|on|y|yes)$/i.test(envv('SETUP_LIVE'));
/** 로그인이 꺼진 배포에서는 실제 등록·매체 조회를 막음. 로컬 실행(test/dev-server.js)만 예외 */
function openLocked() { return !require('./auth').loginOn() && !/^1$/.test(envv('SETUP_LOCAL')); }
/** 실행 가능한 사람 — SETUP_ADMINS 가 비어 있으면 로그인한 누구나 */
function canRun(name) { const a = list('SETUP_ADMINS'); return !a.length || a.includes(String(name || '').normalize('NFC').trim()); }
/** 허용 광고계정 — SETUP_ACCOUNTS = "naver:1234567, meta:1122334455" (비어 있으면 제한 없음) */
function accountAllowed(media, account) {
  const a = list('SETUP_ACCOUNTS'); if (!a.length) return true;
  return a.includes(`${media}:${String(account).replace(/^act_/, '')}`);
}
/** 일예산 상한 — SETUP_MAX_DAILY_BUDGET (원). 비어 있으면 검사하지 않음 */
function checkBudget(p) {
  const max = Number(envv('SETUP_MAX_DAILY_BUDGET')); if (!max) return;
  const b = Number(p && p.dailyBudget);
  if (b && b > max) throw new AdError(`일예산 ${b.toLocaleString('ko-KR')}원이 상한 ${max.toLocaleString('ko-KR')}원(SETUP_MAX_DAILY_BUDGET)을 넘습니다.`);
}

function status() {
  return Object.keys(MEDIA).map((k) => ({ id: k, label: MEDIA[k].label, ready: MEDIA[k].ready(), need: MEDIA[k].need, ops: Object.keys(MEDIA[k].ops), lookups: Object.keys(MEDIA[k].lookups) }));
}

/** step = { media, op, account, conn, params } → { result, calls } */
async function runStep(step, { dry }) {
  const m = MEDIA[step && step.media];
  if (!m) throw new AdError('API 실행을 지원하지 않는 매체입니다: ' + (step && step.media));
  const fn = Object.prototype.hasOwnProperty.call(m.ops, step.op) ? m.ops[step.op] : null;
  if (!fn) throw new AdError(`${m.label}: 지원하지 않는 작업입니다 — ${step.op}`);
  const account = String(step.account || '').trim();
  if (!/^(act_)?\d+$/.test(account)) throw new AdError('광고계정 ID를 숫자로 입력하세요.');
  if (!accountAllowed(step.media, account)) throw new AdError(`허용되지 않은 광고계정입니다 (${step.media}:${account}) — SETUP_ACCOUNTS 확인`);
  const conn = String(step.conn || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const params = step.params || {};
  checkBudget(params);
  if (/__KS_(CAMPAIGN|GROUP|AD)_ID__/.test(JSON.stringify(params))) throw new AdError('추적 URL에 채워지지 않은 ID 자리 표시({캠페인ID}·{그룹ID}·{소재ID})가 있어 보내지 않았습니다. 앞 단계 결과를 확인하세요.');
  let calls = [];
  const result = await withCtx({ conn: conn === '1' ? '' : conn, dry: !!dry }, async () => {
    if (!dry && !m.ready()) throw new AdError(`${m.label} API 키가 없습니다 → Vercel 환경 변수 ${m.need.join(', ')}`);
    try { return await fn(account, params); } finally { calls = require('./http').store().calls || []; }
  });
  return { result, calls };
}

async function lookup(q) {
  if (openLocked()) throw new AdError('로그인이 꺼져 있어 매체 조회를 막았습니다. TEAM_PASSWORD 를 넣어 로그인을 켜면 쓸 수 있습니다.', 403);
  const m = MEDIA[q.media];
  if (!m) throw new AdError('조회를 지원하지 않는 매체입니다.');
  const fn = Object.prototype.hasOwnProperty.call(m.lookups, q.what) ? m.lookups[q.what] : null;
  if (!fn) throw new AdError(`${m.label}: 조회할 수 없는 항목입니다 — ${q.what}`);
  const account = String(q.account || '').trim();
  if (!/^(act_)?\d+$/.test(account)) throw new AdError('광고계정 ID를 숫자로 입력하세요.');
  if (!accountAllowed(q.media, account)) throw new AdError(`허용되지 않은 광고계정입니다 (${q.media}:${account})`);
  const conn = String(q.conn || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return withCtx({ conn: conn === '1' ? '' : conn }, async () => {
    if (!m.ready()) throw new AdError(`${m.label} API 키가 없습니다 → Vercel 환경 변수 ${m.need.join(', ')}`);
    return fn(account, q);
  });
}

module.exports = { MEDIA, status, runStep, lookup, liveOn, canRun, openLocked };
