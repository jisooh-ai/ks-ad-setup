// 매체 연결 상태·실행 모드
const wrap = require('./_util');
const A = require('../lib/auth');
const O = require('../lib/ops');
const L = require('../lib/log');

module.exports = wrap(async (req, res) => {
  const s = A.requireSession(req, res); if (!s) return;
  res.json({ name: s.n || '', live: O.liveOn() && !O.openLocked(), locked: O.openLocked(), canRun: O.canRun(s.n), log: L.logOn(), notify: !!process.env.MATTERMOST_WEBHOOK_URL, media: O.status(),
    maxDailyBudget: Number(process.env.SETUP_MAX_DAILY_BUDGET) || 0 });
});
