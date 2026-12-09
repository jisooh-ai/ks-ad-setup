// 카카오 키워드광고(다음 검색) · 카카오모먼트 — 비즈니스 토큰
// 필요: KAKAO_BIZ_TOKEN (키워드광고 전용이면 KAKAO_KEYWORD_TOKEN). 원장 사이트 '카카오 연결'로 발급한 토큰을 그대로 사용
// 키워드광고: 캠페인·광고그룹·키워드 생성, ON/OFF, 일예산, 입찰가  (developers.kakao.com/docs/latest/ko/keyword-ad)
// 모먼트: ON/OFF, 일예산만 (구조 생성은 파일 내보내기)                (developers.kakao.com/docs/latest/ko/kakaomoment)
const { AdError, env, send, http, short, sleep, store } = require('../http');

const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
const idOk = (id) => { if (!/^\d+$/.test(String(id || ''))) throw new AdError('카카오: ID는 숫자여야 합니다 — ' + id); return Number(id); };
const msgOf = (r) => short((r.j && ((r.j.extras && r.j.extras.detailMsg) || r.j.msg || r.j.message || r.j.error_description)) || r.text);

/* ---------------- 키워드광고 ---------------- */
const kwBase = () => env('KAKAO_KEYWORD_API_BASE') || 'https://api.keywordad.kakao.com';
const kwTok = () => env('KAKAO_KEYWORD_TOKEN') || env('KAKAO_BIZ_TOKEN');
const kwHdr = (acc) => ({ authorization: 'Bearer ' + kwTok(), adAccountId: String(acc) });
function kwFail(r, what, acc) {
  const m = msgOf(r);
  if (r.status === 401) return new AdError(`카카오 키워드광고 ${what}: 토큰 만료·권한 없음 → 원장 사이트 '카카오 연결'로 keyword_management 포함해 다시 발급 (${m})`);
  if (r.status === 403) return new AdError(`카카오 키워드광고 ${what}: 광고계정 ${acc} 권한 없음 (${m})`);
  return new AdError(`카카오 키워드광고 ${what} 실패 (${r.status}): ${m}`);
}
async function kwWrite(label, acc, method, path, body, fake) {
  const r = await send(label, method, kwBase() + path, { headers: kwHdr(acc), body, fake });
  if (!r.ok) throw kwFail(r, label, acc);
  return r.j;
}
async function kwGet(acc, path) {
  const r = await http(kwBase() + path, { headers: kwHdr(acc) });
  if (!r.ok) throw kwFail(r, '조회', acc);
  return r.j;
}
const KW_PATH = { campaign: 'campaigns', adgroup: 'adGroups', keyword: 'keywords' };
const kwPath = (type, id) => { if (!KW_PATH[type]) throw new AdError('카카오 키워드광고: 알 수 없는 대상 ' + type); return `/openapi/v1/${KW_PATH[type]}/${idOk(id)}`; };

const kakaokw = {
  id: 'kakaokw', label: '카카오 키워드광고', need: ['KAKAO_BIZ_TOKEN'], ready: () => !!kwTok(),
  ops: {
    async createCampaign(acc, p) {
      const body = { bizChannelId: idOk(p.channelId), name: p.name };
      if (num(p.dailyBudget) !== null) body.dailyBudgetAmount = num(p.dailyBudget);
      if (p.traceUrl !== undefined && p.traceUrl !== '') body.traceUrl = !!p.traceUrl;   // 카카오 자체 추적URL — 빌더 UTM과 중복되므로 화면에서 선택
      const j = await kwWrite('캠페인 생성', acc, 'POST', '/openapi/v1/campaigns', body, { id: 0 });
      if (p.off) await kwWrite('캠페인 OFF', acc, 'PATCH', `/openapi/v1/campaigns/${j.id}/onOff`, { id: j.id, config: 'OFF' });
      return { id: String(j.id), name: j.name || p.name };
    },
    async createAdgroup(acc, p) {
      const body = { campaignId: idOk(p.campaignId), name: p.name };
      if (num(p.bid) !== null) body.bidAmount = num(p.bid);
      if (num(p.dailyBudget) !== null) body.dailyBudgetAmount = num(p.dailyBudget);
      const j = await kwWrite('광고그룹 생성', acc, 'POST', '/openapi/v1/adGroups', body, { id: 0 });
      if (p.off) await kwWrite('광고그룹 OFF', acc, 'PATCH', `/openapi/v1/adGroups/${j.id}/onOff`, { config: 'OFF' });
      return { id: String(j.id), name: j.name || p.name };
    },
    /** 키워드 등록 — 한 번에 최대 100개. 키워드마다 입찰가·랜딩 URL을 줄 수 있음. 이미 있는 키워드는 응답에서 빠짐 */
    async createKeywords(acc, p) {
      const items = (p.items || []).slice(0, 100);
      if (!items.length) throw new AdError('카카오 키워드광고: 등록할 키워드가 없습니다.');
      const body = { adGroupId: idOk(p.adgroupId), individualKeywords: items.map((k) => {
        const o = { text: k.keyword, bidStrategy: num(k.bid) !== null ? { type: 'MANUAL', bidAmount: num(k.bid) } : { type: 'AD_GROUP', bidAmount: null } };
        if (k.url) o.landingInfo = { rspvLandingUrl: k.url };
        return o;
      }) };
      const j = await kwWrite(`키워드 ${items.length}개 등록`, acc, 'POST', '/openapi/v1/keywords/individual', body, () => items.map((k) => ({ id: 0, text: k.keyword })));
      const list = Array.isArray(j) ? j : [];
      if (p.off) for (const k of list) { if (k.id) { await kwWrite('키워드 OFF', acc, 'PATCH', `/openapi/v1/keywords/${k.id}/onOff`, { config: 'OFF' }); } }
      const got = new Set(list.map((x) => x.text));
      return { count: list.length, ids: list.map((x) => ({ keyword: x.text, id: String(x.id) })), rejected: store().dry ? [] : items.filter((k) => !got.has(k.keyword)).map((k) => ({ keyword: k.keyword, reason: '응답에 없음 (이미 등록됐거나 등록 불가)' })) };
    },
    async setStatus(acc, p) {
      const body = { config: p.on ? 'ON' : 'OFF' }; if (p.type === 'campaign') body.id = idOk(p.id);
      await kwWrite(`${p.type} ${body.config}`, acc, 'PATCH', kwPath(p.type, p.id) + '/onOff', body);
      return { id: String(p.id), on: !!p.on };
    },
    async setBudget(acc, p) {
      if (p.type !== 'campaign' && p.type !== 'adgroup') throw new AdError('카카오 키워드광고: 예산은 캠페인·광고그룹만 바꿀 수 있습니다.');
      await kwWrite(`${p.type} 일예산 변경`, acc, 'PATCH', kwPath(p.type, p.id) + '/dailyBudget', { dailyBudgetAmount: num(p.dailyBudget) });
      return { id: String(p.id), dailyBudget: num(p.dailyBudget) };
    },
    async setBid(acc, p) {
      if (p.type === 'adgroup') await kwWrite('광고그룹 입찰가 변경', acc, 'PATCH', kwPath('adgroup', p.id) + '/bidAmount', { bidAmount: num(p.bid) });
      else if (p.type === 'keyword') await kwWrite('키워드 입찰가 변경', acc, 'PATCH', kwPath('keyword', p.id) + '/bidStrategy', { bidStrategy: { type: 'MANUAL', bidAmount: num(p.bid) } });
      else throw new AdError('카카오 키워드광고: 입찰가는 광고그룹·키워드만 바꿀 수 있습니다.');
      return { id: String(p.id), bid: num(p.bid) };
    },
  },
  lookups: {
    async channels(acc) {
      const j = await kwGet(acc, '/openapi/v1/bizChannels');
      const list = Array.isArray(j) ? j : (j && j.content) || [];
      return list.map((c) => ({ id: String(c.id), name: c.name || c.url || String(c.id) }));
    },
    async campaigns(acc) {
      const j = await kwGet(acc, '/openapi/v1/campaigns');
      const list = Array.isArray(j) ? j : (j && j.content) || [];
      return list.map((c) => ({ id: String(c.id), name: c.name, on: c.config === 'ON', dailyBudget: c.dailyBudgetAmount == null ? null : c.dailyBudgetAmount, channelId: c.bizChannelId ? String(c.bizChannelId) : '' }));
    },
    async adgroups(acc, q) {
      const j = await kwGet(acc, '/openapi/v1/adGroups?campaignId=' + idOk(q.campaignId));
      const list = Array.isArray(j) ? j : (j && j.content) || [];
      return list.map((g) => ({ id: String(g.id), name: g.name, on: g.config === 'ON', dailyBudget: g.dailyBudgetAmount == null ? null : g.dailyBudgetAmount, bid: g.bidAmount, campaignId: String(g.campaignId || q.campaignId) }));
    },
  },
};

/* ---------------- 카카오모먼트 (ON/OFF · 일예산) ---------------- */
const moBase = () => env('KAKAO_MOMENT_API_BASE') || 'https://apis.moment.kakao.com';
const moHdr = (acc) => ({ authorization: 'Bearer ' + env('KAKAO_BIZ_TOKEN'), adAccountId: String(acc) });
const MO_PATH = { campaign: 'campaigns', adgroup: 'adGroups' };
async function moWrite(label, acc, path, body, waitMs) {
  const r = await send(label, 'PUT', moBase() + path, { headers: moHdr(acc), body });
  if (!r.ok) throw new AdError(`카카오모먼트 ${label} 실패 (${r.status}): ${msgOf(r)}`);
  if (!r.dry && waitMs) await sleep(waitMs);   // 캠페인 변경은 광고계정당 5초에 1회, 광고그룹은 1초에 1회 제한
  return r.j;
}
const kakao = {
  id: 'kakao', label: '카카오모먼트', need: ['KAKAO_BIZ_TOKEN'], ready: () => !!env('KAKAO_BIZ_TOKEN'),
  ops: {
    async setStatus(acc, p) {
      if (!MO_PATH[p.type]) throw new AdError('카카오모먼트: ON/OFF는 캠페인·광고그룹만 지원합니다.');
      await moWrite(`${p.type} ${p.on ? 'ON' : 'OFF'}`, acc, `/openapi/v4/${MO_PATH[p.type]}/onOff`, { id: idOk(p.id), config: p.on ? 'ON' : 'OFF' }, p.type === 'campaign' ? 5200 : 1100);
      return { id: String(p.id), on: !!p.on };
    },
    async setBudget(acc, p) {
      if (!MO_PATH[p.type]) throw new AdError('카카오모먼트: 일예산은 캠페인·광고그룹만 지원합니다.');
      const b = num(p.dailyBudget);
      if (p.type === 'adgroup' && b === null) throw new AdError('카카오모먼트: 광고그룹 일예산은 비울 수 없습니다.');
      await moWrite(`${p.type} 일예산 변경`, acc, `/openapi/v4/${MO_PATH[p.type]}/dailyBudgetAmount`, { id: idOk(p.id), dailyBudgetAmount: b }, p.type === 'campaign' ? 5200 : 1100);
      return { id: String(p.id), dailyBudget: b };
    },
  },
  lookups: {
    async campaigns(acc) {
      const r = await http(moBase() + '/openapi/v4/campaigns', { headers: moHdr(acc) });
      if (!r.ok) throw new AdError(`카카오모먼트 조회 실패 (${r.status}): ${msgOf(r)}`);
      return ((r.j && r.j.content) || []).map((c) => ({ id: String(c.id), name: c.name, on: c.config === 'ON', dailyBudget: c.dailyBudgetAmount == null ? null : c.dailyBudgetAmount }));
    },
    async adgroups(acc, q) {
      const r = await http(moBase() + '/openapi/v4/adGroups?campaignId=' + idOk(q.campaignId), { headers: moHdr(acc) });
      if (!r.ok) throw new AdError(`카카오모먼트 조회 실패 (${r.status}): ${msgOf(r)}`);
      return ((r.j && r.j.content) || []).map((g) => ({ id: String(g.id), name: g.name, on: g.config === 'ON', dailyBudget: g.dailyBudgetAmount == null ? null : g.dailyBudgetAmount, campaignId: String(q.campaignId) }));
    },
  },
};

module.exports = { kakaokw, kakao };
