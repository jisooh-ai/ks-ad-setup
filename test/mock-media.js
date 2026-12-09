// 매체 API 흉내 서버 — 받은 요청을 기록하고 문서에 나온 형식의 응답을 돌려줌 (테스트 전용)
const http = require('http');
function start() {
  const seen = []; let seq = 100;
  const srv = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    const u = new URL(req.url, 'http://x');
    let body = null; const ct = req.headers['content-type'] || '';
    if (raw) body = ct.includes('json') ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw));
    seen.push({ method: req.method, path: u.pathname, query: Object.fromEntries(u.searchParams), body, headers: req.headers });
    const send = (o, code) => { res.statusCode = code || 200; res.setHeader('content-type', 'application/json'); res.end(o === undefined ? '' : JSON.stringify(o)); };
    const p = u.pathname, id = ++seq;
    // 네이버
    if (p.startsWith('/ncc/')) {
      if (!req.headers['x-signature'] || !req.headers['x-customer']) return send({ title: 'no signature' }, 401);
      if (p === '/ncc/campaigns' && req.method === 'POST') return send(Object.assign({}, body, { nccCampaignId: 'cmp-' + id, userLock: false }));
      if (p === '/ncc/adgroups' && req.method === 'POST') return send(Object.assign({}, body, { nccAdgroupId: 'grp-' + id, userLock: false }));
      if (p === '/ncc/keywords' && req.method === 'POST') return send(body.map((k, i) => k.keyword === '금지어' ? { keyword: k.keyword, resultStatus: { code: 3506, message: '등록할 수 없는 키워드' } } : Object.assign({}, k, { nccKeywordId: 'nkw-' + id + '-' + i, nccAdgroupId: u.searchParams.get('nccAdgroupId') })));
      if (p === '/ncc/ads' && req.method === 'POST') return send(Object.assign({}, body, { nccAdId: 'nad-' + id }));
      if (req.method === 'GET' && p === '/ncc/campaigns') return send([{ nccCampaignId: 'cmp-1', name: '기존 캠페인', userLock: false, useDailyBudget: true, dailyBudget: 50000, campaignTp: 'WEB_SITE' }]);
      if (req.method === 'GET' && p === '/ncc/channels') return send([{ nccBusinessChannelId: 'bsn-1', name: 'ks-rentcar.com', channelTp: 'SITE' }]);
      if (req.method === 'GET') return send({ nccCampaignId: p.split('/').pop(), name: '현재값', userLock: false, dailyBudget: 10000, useDailyBudget: true });
      if (req.method === 'PUT') return send(body);
    }
    // 카카오 키워드광고
    if (p.startsWith('/openapi/v1/')) {
      if (!req.headers.adaccountid) return send({ msg: 'no account' }, 400);
      if (p.endsWith('/campaigns') && req.method === 'POST') return send(Object.assign({ id, config: 'ON' }, body));
      if (p.endsWith('/adGroups') && req.method === 'POST') return send(Object.assign({ id, config: 'ON' }, body));
      if (p.endsWith('/keywords/individual')) return send(body.individualKeywords.map((k, i) => ({ id: id * 10 + i, text: k.text, config: 'ON' })));
      if (req.method === 'PATCH') return send(undefined);
    }
    // 카카오모먼트
    if (p.startsWith('/openapi/v4/')) return send(undefined);
    // 메타
    if (/^\/v\d+\.\d+\//.test(p)) {
      if (!/^Bearer /.test(req.headers.authorization || '')) return send({ error: { code: 190, message: 'no token' } }, 400);
      if (p.endsWith('/campaigns') && req.method === 'POST') return send({ id: '9' + id });
      if (p.endsWith('/copies')) return send(body.adset_id !== undefined || !('deep_copy' in body) ? { copied_ad_id: '7' + id } : { copied_adset_id: '8' + id });
      if (p.endsWith('/adcreatives')) return send({ id: '6' + id });
      if (req.method === 'GET') return send({ id: p.split('/').pop(), name: '광고', creative: { id: '55', name: '소재', object_story_spec: { page_id: '1', link_data: { link: 'https://www.ks-rentcar.com/' } } } });
      return send({ success: true });
    }
    send({ error: 'unknown ' + p }, 404);
  });
  return new Promise((r) => srv.listen(0, () => r({ srv, seen, url: 'http://127.0.0.1:' + srv.address().port })));
}
module.exports = { start };
