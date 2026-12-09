// 네이버 검색광고(파워링크) — https://api.searchad.naver.com
// 필요: NAVER_SA_API_KEY, NAVER_SA_SECRET (계정마다 다르면 NAVER_SA_KEYS = {"고객ID":{"key":"…","secret":"…"}})
// 요청 형식은 네이버 공식 샘플(github.com/naver/searchad-apidoc)의 캠페인·광고그룹·키워드·소재 예제를 따름.
const crypto = require('crypto');
const { AdError, env, send, http, short, store } = require('../http');

function keys(customer) {
  try { const m = JSON.parse(env('NAVER_SA_KEYS') || '{}'); if (m[customer]) return m[customer]; } catch { /* 형식 오류는 기본 키 */ }
  return { key: env('NAVER_SA_API_KEY'), secret: env('NAVER_SA_SECRET') };
}
const ready = () => !!((env('NAVER_SA_API_KEY') && env('NAVER_SA_SECRET')) || env('NAVER_SA_KEYS'));
const base = () => env('NAVER_SA_API_BASE') || 'https://api.searchad.naver.com';

function headers(customer, method, path) {
  const k = keys(customer);
  if (!k.key || !k.secret) throw new AdError(`네이버 고객ID ${customer}의 API 키가 없습니다 (NAVER_SA_API_KEY·NAVER_SA_SECRET).`);
  const ts = String(Date.now());
  const sig = crypto.createHmac('sha256', k.secret).update(`${ts}.${method}.${path}`).digest('base64');   // 서명은 쿼리 없는 경로 기준
  return { 'X-Timestamp': ts, 'X-API-KEY': k.key, 'X-Customer': String(customer), 'X-Signature': sig };
}
const fail = (r, what) => new AdError(`네이버 ${what} 실패 (${r.status}): ${short(r.j && (r.j.title || r.j.detail || r.j.message) || r.text)}`);
const qs = (o) => (o && Object.keys(o).length ? '?' + new URLSearchParams(o) : '');

async function get(customer, path, params) {
  const r = await http(base() + path + qs(params), { headers: headers(customer, 'GET', path) });
  if (!r.ok) throw fail(r, '조회');
  return r.j;
}
async function write(label, customer, method, path, params, body, fake) {
  const dry = store().dry;
  const r = await send(label, method, base() + path + qs(params), { headers: dry ? {} : headers(customer, method, path), body, fake });
  if (!r.ok) throw fail(r, label);
  return r.j;
}
// 수정은 '현재 값 조회 → 바꿀 칸만 수정 → PUT ?fields=' (공식 샘플 방식). 미리보기에서는 조회하지 않음
async function update(label, customer, path, fields, patch) {
  const cur = store().dry ? {} : await get(customer, path);
  return write(label, customer, 'PUT', path, { fields }, Object.assign({}, cur, patch), patch);
}
const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
const PATHS = { campaign: '/ncc/campaigns/', adgroup: '/ncc/adgroups/', keyword: '/ncc/keywords/', ad: '/ncc/ads/' };
function pathOf(type, id) {
  if (!PATHS[type]) throw new AdError('네이버: 알 수 없는 대상 ' + type);
  if (!/^[\w-]+$/.test(String(id || ''))) throw new AdError('네이버: ID 형식이 맞지 않습니다 — ' + id);
  return PATHS[type] + id;
}

const ops = {
  /** 캠페인 생성 (파워링크 = WEB_SITE). off 면 만든 직후 OFF */
  async createCampaign(acc, p) {
    const body = { customerId: Number(acc), campaignTp: 'WEB_SITE', name: p.name };
    const b = num(p.dailyBudget);
    body.useDailyBudget = b !== null; if (b !== null) body.dailyBudget = b;
    if (p.startDate) { body.usePeriod = true; body.periodStartDt = p.startDate + 'T00:00:00.000+09:00'; if (p.endDate) body.periodEndDt = p.endDate + 'T23:59:59.000+09:00'; }
    const j = await write('캠페인 생성', acc, 'POST', '/ncc/campaigns', null, body, { nccCampaignId: 'cmp-미리보기' });
    if (p.off) await update('캠페인 OFF', acc, '/ncc/campaigns/' + j.nccCampaignId, 'userLock', { userLock: true });
    return { id: j.nccCampaignId, name: j.name || p.name };
  },
  async createAdgroup(acc, p) {
    const body = { customerId: Number(acc), nccCampaignId: p.campaignId, name: p.name, pcChannelId: p.channelId, mobileChannelId: p.mobileChannelId || p.channelId };
    if (num(p.bid) !== null) body.bidAmt = num(p.bid);
    const b = num(p.dailyBudget);
    if (b !== null) { body.useDailyBudget = true; body.dailyBudget = b; }
    const j = await write('광고그룹 생성', acc, 'POST', '/ncc/adgroups', null, body, { nccAdgroupId: 'grp-미리보기' });
    if (p.off) await update('광고그룹 OFF', acc, '/ncc/adgroups/' + j.nccAdgroupId, 'userLock', { userLock: true });
    return { id: j.nccAdgroupId, name: j.name || p.name };
  },
  /** 키워드 등록 — 한 번에 최대 100개. items: [{keyword, bid, url}] */
  async createKeywords(acc, p) {
    const items = (p.items || []).slice(0, 100);
    if (!items.length) throw new AdError('네이버: 등록할 키워드가 없습니다.');
    const body = items.map((k) => {
      const o = { keyword: k.keyword, userLock: !!p.off };
      if (num(k.bid) !== null) { o.bidAmt = num(k.bid); o.useGroupBidAmt = false; } else o.useGroupBidAmt = true;
      if (k.url) o.links = { pc: { final: k.url }, mobile: { final: k.url } };
      return o;
    });
    const j = await write(`키워드 ${items.length}개 등록`, acc, 'POST', '/ncc/keywords', { nccAdgroupId: p.adgroupId }, body, () => items.map((k) => ({ keyword: k.keyword, nccKeywordId: 'nkw-미리보기' })));
    const list = Array.isArray(j) ? j : [];
    const bad = list.filter((x) => x.resultStatus && x.resultStatus.code && Number(x.resultStatus.code) !== 0);
    return { count: list.length - bad.length, ids: list.filter((x) => x.nccKeywordId).map((x) => ({ keyword: x.keyword, id: x.nccKeywordId })), rejected: bad.map((x) => ({ keyword: x.keyword, reason: x.resultStatus.message })) };
  },
  /** 텍스트 소재(TEXT_45) 등록 */
  async createAd(acc, p) {
    const body = { type: 'TEXT_45', nccAdgroupId: p.adgroupId, userLock: !!p.off, ad: { headline: p.headline, description: p.description, pc: { final: p.url }, mobile: { final: p.mobileUrl || p.url } } };
    if (p.inspectRequestMsg) body.inspectRequestMsg = p.inspectRequestMsg;
    const j = await write('소재 등록', acc, 'POST', '/ncc/ads', null, body, { nccAdId: 'nad-미리보기' });
    return { id: j.nccAdId };
  },
  async setStatus(acc, p) {
    await update(`${p.type} ${p.on ? 'ON' : 'OFF'}`, acc, pathOf(p.type, p.id), 'userLock', { userLock: !p.on });
    return { id: p.id, on: !!p.on };
  },
  async setBudget(acc, p) {
    if (p.type !== 'campaign' && p.type !== 'adgroup') throw new AdError('네이버: 예산은 캠페인·광고그룹만 바꿀 수 있습니다.');
    const b = num(p.dailyBudget);
    await update(`${p.type} 일예산 변경`, acc, pathOf(p.type, p.id), 'budget', b === null ? { useDailyBudget: false } : { useDailyBudget: true, dailyBudget: b });
    return { id: p.id, dailyBudget: b };
  },
  async setBid(acc, p) {
    if (p.type !== 'adgroup' && p.type !== 'keyword') throw new AdError('네이버: 입찰가는 광고그룹·키워드만 바꿀 수 있습니다.');
    const patch = { bidAmt: num(p.bid) }; if (p.type === 'keyword') patch.useGroupBidAmt = false;
    await update(`${p.type} 입찰가 변경`, acc, pathOf(p.type, p.id), 'bidAmt', patch);
    return { id: p.id, bid: patch.bidAmt };
  },
};

const lookups = {
  async channels(acc) {
    const j = await get(acc, '/ncc/channels');
    return (Array.isArray(j) ? j : []).map((c) => ({ id: c.nccBusinessChannelId, name: `${c.name || ''} (${c.channelTp || ''})`, type: c.channelTp }));
  },
  async campaigns(acc) {
    const j = await get(acc, '/ncc/campaigns');
    return (Array.isArray(j) ? j : []).map((c) => ({ id: c.nccCampaignId, name: c.name, on: !c.userLock, dailyBudget: c.useDailyBudget ? c.dailyBudget : null, type: c.campaignTp }));
  },
  async adgroups(acc, q) {
    const j = await get(acc, '/ncc/adgroups', q.campaignId ? { nccCampaignId: q.campaignId } : null);
    return (Array.isArray(j) ? j : []).map((g) => ({ id: g.nccAdgroupId, name: g.name, on: !g.userLock, dailyBudget: g.useDailyBudget ? g.dailyBudget : null, bid: g.bidAmt, campaignId: g.nccCampaignId, channelId: g.pcChannelId }));
  },
};

module.exports = { id: 'naver', label: '네이버 파워링크', need: ['NAVER_SA_API_KEY', 'NAVER_SA_SECRET'], ready, ops, lookups };
