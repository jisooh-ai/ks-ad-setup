// 공통 응답 처리 + 접속 IP 제한
const G = require('../lib/ipguard');
module.exports = function wrap(fn, opt) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!(opt && opt.skipIp) && !G.isAllowed(req)) {
      return res.status(403).json({ error: `허용되지 않은 접속 위치입니다 (현재 IP ${G.clientIp(req)}). 사무실 네트워크에서 접속하세요.`, ipBlocked: true });
    }
    try {
      if (typeof req.body === 'string') { try { req.body = JSON.parse(req.body); } catch { req.body = {}; } }
      await fn(req, res);
    } catch (e) {
      console.error(e);
      res.status(e.status || 500).json({ error: e.status ? e.message : '서버 오류가 발생했습니다. 잠시 후 다시 시도하세요.' });
    }
  };
};
