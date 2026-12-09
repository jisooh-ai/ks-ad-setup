const wrap = require('./_util');
const A = require('../lib/auth');

module.exports = wrap(async (req, res) => {
  if (req.method === 'GET') {
    const s = A.session(req);
    return res.json({ ok: !!s, name: s ? s.n : '', open: !A.loginOn() });
  }
  if (req.method === 'DELETE') { A.clearCookie(res); return res.json({ ok: true }); }
  if (req.method !== 'POST') return res.status(405).json({ error: '허용되지 않은 요청입니다.' });
  const { password, name } = req.body || {};
  const nm = String(name || '').trim();
  if (!nm) return res.status(400).json({ error: '이름을 입력하세요. 실행 기록에 남습니다.' });
  if (A.loginOn() && !A.checkLogin(nm, password)) {
    await new Promise((r) => setTimeout(r, 600));
    return res.status(401).json({ error: '접속 코드가 맞지 않습니다.' });
  }
  A.issue(res, nm);
  res.json({ ok: true, name: nm });
});
