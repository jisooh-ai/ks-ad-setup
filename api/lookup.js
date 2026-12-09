// 매체의 현재 구조 조회 — 비즈채널·캠페인·광고그룹(광고세트)·광고
const wrap = require('./_util');
const A = require('../lib/auth');
const O = require('../lib/ops');

module.exports = wrap(async (req, res) => {
  const s = A.requireSession(req, res); if (!s) return;
  if (req.method !== 'GET') return res.status(405).json({ error: '허용되지 않은 요청입니다.' });
  const u = new URL(req.url, 'https://x');
  const q = Object.fromEntries(u.searchParams);
  res.json({ items: await O.lookup(q) });
});
