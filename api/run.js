// 세팅 단계 1개 실행 (화면이 단계를 순서대로 호출)
// POST { runId, no, total, label, dry, step:{ media, op, account, conn, params } }
// dry=true 면 매체에 보내지 않고 '보낼 요청'만 돌려줌. 실제 등록은 SETUP_LIVE=1 + 실행 권한이 있을 때만.
const wrap = require('./_util');
const A = require('../lib/auth');
const O = require('../lib/ops');
const L = require('../lib/log');

module.exports = wrap(async (req, res) => {
  const s = A.requireSession(req, res); if (!s) return;
  if (req.method !== 'POST') return res.status(405).json({ error: '허용되지 않은 요청입니다.' });
  const b = req.body || {};
  if (b.finish) {   // 실행 종료 알림
    const t = b.finish;
    const sent = await L.notify(`#### 광고 세팅 실행 ${Number(t.fail) ? '⚠️ 일부 실패' : '완료'}\n- 실행자: ${s.n || '-'} · 매체: ${String(t.media || '').slice(0, 40)} · 브랜드: ${String(t.brand || '').slice(0, 40)}\n- 단계: 성공 ${Number(t.ok) || 0} / 실패 ${Number(t.fail) || 0} / 전체 ${Number(t.total) || 0}\n- 내용: ${String(t.summary || '').slice(0, 300)}`);
    return res.json({ ok: true, notified: sent });
  }
  const dry = !!b.dry;
  if (!dry) {
    if (O.openLocked()) return res.status(403).json({ error: '로그인이 꺼져 있어 실제 등록을 막았습니다. Vercel 환경 변수 TEAM_PASSWORD(또는 TEAM_USERS)를 넣어 로그인을 켜야 실행할 수 있습니다.' });
    if (!O.liveOn()) return res.status(403).json({ error: '실제 등록이 꺼져 있습니다 (미리보기 전용). Vercel 환경 변수 SETUP_LIVE=1 을 넣고 Redeploy 하면 켜집니다.' });
    if (!O.canRun(s.n)) return res.status(403).json({ error: `${s.n || '이 계정'}은(는) 실행 권한이 없습니다 (SETUP_ADMINS). 미리보기·파일 내보내기는 가능합니다.` });
  }
  const step = b.step || {};
  const base = { run_id: String(b.runId || '').slice(0, 40), step_no: Number(b.no) || 0, user_name: s.n || '', media: String(step.media || ''), account: String(step.account || ''), op: String(step.op || ''), label: String(b.label || '').slice(0, 200) };
  try {
    const out = await O.runStep(step, { dry });
    let logged = false;
    if (!dry) logged = await L.save(Object.assign(base, { ok: true, request: step.params || {}, response: out.result || {} }));
    res.json({ ok: true, dry, result: out.result, calls: out.calls, logged });
  } catch (e) {
    if (!dry) await L.save(Object.assign(base, { ok: false, request: step.params || {}, response: { error: e.message } }));
    if (e.name !== 'AdError') throw e;
    res.status(e.status || 400).json({ error: e.message });
  }
});
