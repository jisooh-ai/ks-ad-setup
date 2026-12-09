// 메타 (Marketing API) — https://graph.facebook.com
// 필요: META_ACCESS_TOKEN — 시스템 사용자 토큰에 **ads_management** 권한 (원장 수집용 ads_read 토큰만으로는 생성·수정 불가)
// 선택: META_API_VERSION (기본 v25.0)
// 광고세트·광고는 타겟·픽셀·소재 설정을 새로 정하지 않고 '템플릿 광고세트 복제' 방식으로 만든다 (/copies).
const { AdError, env, send, http, short } = require('../http');

const ver = () => env('META_API_VERSION') || 'v25.0';
const base = () => `${env('META_API_BASE') || 'https://graph.facebook.com'}/${ver()}`;
const tok = () => env('META_ACCESS_TOKEN');
const act = (acc) => 'act_' + String(acc).replace(/^act_/, '');
const idOk = (id) => { if (!/^\d+$/.test(String(id || ''))) throw new AdError('메타: ID는 숫자여야 합니다 — ' + id); return String(id); };
const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
function fail(r, what) {
  const e = (r.j && r.j.error) || {};
  const m = short(e.error_user_msg || e.message || r.text);
  if (e.code === 200 || e.code === 10 || /permission/i.test(m)) return new AdError(`메타 ${what}: 권한 없음 → 토큰에 ads_management 권한과 광고 계정 자산이 있는지 확인 (${m})`);
  if (e.code === 190) return new AdError(`메타 ${what}: 토큰 만료·무효 → META_ACCESS_TOKEN 재발급 (${m})`);
  return new AdError(`메타 ${what} 실패 (${r.status}): ${m}`);
}
async function post(label, path, form, fake) {
  const f = {};
  Object.keys(form).forEach((k) => { const v = form[k]; if (v !== undefined && v !== null && v !== '') f[k] = typeof v === 'object' ? JSON.stringify(v) : String(v); });
  const r = await send(label, 'POST', `${base()}/${path}`, { headers: { authorization: 'Bearer ' + tok() }, form: f, fake });
  if (!r.ok) throw fail(r, label);
  return r.j;
}
async function get(path, params) {
  const out = [];
  let url = `${base()}/${path}?${new URLSearchParams(Object.assign({ limit: '200' }, params))}`;
  for (let page = 0; url && page < 20; page++) {
    const r = await http(url, { headers: { authorization: 'Bearer ' + tok() } });
    if (!r.ok) throw fail(r, '조회');
    if (!Array.isArray(r.j.data)) return r.j;
    r.j.data.forEach((x) => out.push(x));
    url = r.j.paging && r.j.paging.next;
  }
  return out;
}
// KRW 계정은 소수 단위가 없어 일예산 = 원 금액 그대로
const iso = (d, end) => (d ? `${d}T${end ? '23:59:59' : '00:00:00'}+0900` : undefined);
const renameNone = { rename_strategy: 'NO_RENAME' };

const ops = {
  /** 캠페인 생성 — 항상 PAUSED 로 만들고, off=false 면 뒤에서 ACTIVE 로 바꿈 */
  async createCampaign(acc, p) {
    if (!p.objective) throw new AdError('메타: 캠페인 목표(objective)를 고르세요.');
    const form = { name: p.name, objective: p.objective, status: 'PAUSED', special_ad_categories: p.specialAdCategories || [] };
    if (num(p.dailyBudget) !== null) form.daily_budget = num(p.dailyBudget);   // 캠페인 예산(어드밴티지+ 캠페인 예산)
    else form.is_adset_budget_sharing_enabled = false;                        // 광고세트 예산 방식
    if (p.bidStrategy) form.bid_strategy = p.bidStrategy;
    const j = await post('캠페인 생성', `${act(acc)}/campaigns`, form, { id: '미리보기' });
    if (!p.off) await post('캠페인 ON', j.id, { status: 'ACTIVE' });
    return { id: String(j.id), name: p.name };
  },
  /** 템플릿 광고세트 복제 → 이름·예산·일정 지정. deepCopy 면 안의 광고까지 복제(동기 복제는 광고세트+광고 합쳐 3개까지) */
  async copyAdset(acc, p) {
    const form = { campaign_id: p.campaignId ? idOk(p.campaignId) : undefined, deep_copy: !!p.deepCopy, status_option: 'PAUSED', rename_options: renameNone, start_time: iso(p.startDate), end_time: iso(p.endDate, true) };
    const j = await post('광고세트 복제', `${idOk(p.templateId)}/copies`, form, { copied_adset_id: '미리보기' });
    const id = String(j.copied_adset_id || (j.ad_object_ids && j.ad_object_ids[0] && j.ad_object_ids[0].copied_id) || '');
    if (!id) throw new AdError('메타 광고세트 복제: 응답에 새 광고세트 ID가 없습니다 — 광고관리자에서 복제 여부를 확인하세요.');
    const patch = { name: p.name };
    if (num(p.dailyBudget) !== null) patch.daily_budget = num(p.dailyBudget);
    if (!p.off) patch.status = 'ACTIVE';
    await post('광고세트 이름·예산 지정', id, patch);
    return { id, name: p.name };
  },
  /** 광고 복제 (템플릿 광고 → 지정 광고세트) */
  async copyAd(acc, p) {
    const j = await post('광고 복제', `${idOk(p.templateId)}/copies`, { adset_id: p.adsetId ? idOk(p.adsetId) : undefined, status_option: 'PAUSED', rename_options: renameNone }, { copied_ad_id: '미리보기' });
    const id = String(j.copied_ad_id || '');
    if (!id) throw new AdError('메타 광고 복제: 응답에 새 광고 ID가 없습니다.');
    const patch = {}; if (p.name) patch.name = p.name; if (!p.off) patch.status = 'ACTIVE';
    if (Object.keys(patch).length) await post('광고 이름 지정', id, patch);
    return { id, name: p.name || '' };
  },
  /** 광고의 URL 매개변수(url_tags) 지정 — 기존 소재를 복사한 새 소재에 url_tags 를 넣고 광고에 연결 (베타) */
  async setUrlTags(acc, p) {
    const adId = idOk(p.adId);
    const fake = !!require('../http').store().dry;
    const ad = fake ? { creative: { id: '0' } } : await get(adId, { fields: 'name,creative{id,name,object_story_spec,object_story_id,effective_object_story_id,asset_feed_spec,url_tags}' });
    const c = ad.creative || {};
    const form = { name: (c.name || ad.name || 'creative') + ' (url_tags)', url_tags: p.urlTags };
    if (c.object_story_spec) form.object_story_spec = c.object_story_spec;
    else if (c.object_story_id || c.effective_object_story_id) form.object_story_id = c.object_story_id || c.effective_object_story_id;
    else if (!fake) throw new AdError('메타 URL 매개변수: 이 광고의 소재 형식은 자동 복사를 지원하지 않습니다 → 광고관리자에서 직접 입력하세요.');
    if (c.asset_feed_spec) form.asset_feed_spec = c.asset_feed_spec;
    const nc = await post('소재 복사(url_tags 포함)', `${act(acc)}/adcreatives`, form, { id: '미리보기' });
    await post('광고에 새 소재 연결', adId, { creative: { creative_id: nc.id } });
    return { id: adId, creativeId: String(nc.id) };
  },
  async setStatus(acc, p) {
    await post(`${p.type} ${p.on ? 'ON' : 'OFF'}`, idOk(p.id), { status: p.on ? 'ACTIVE' : 'PAUSED' });
    return { id: String(p.id), on: !!p.on };
  },
  async setBudget(acc, p) {
    if (num(p.dailyBudget) === null) throw new AdError('메타: 일예산을 입력하세요.');
    await post(`${p.type} 일예산 변경`, idOk(p.id), { daily_budget: num(p.dailyBudget) });
    return { id: String(p.id), dailyBudget: num(p.dailyBudget) };
  },
};

const row = (x) => ({ id: String(x.id), name: x.name, on: x.status === 'ACTIVE', dailyBudget: x.daily_budget ? Number(x.daily_budget) : null });
const lookups = {
  campaigns: async (acc) => (await get(`${act(acc)}/campaigns`, { fields: 'id,name,status,daily_budget,objective', effective_status: JSON.stringify(['ACTIVE', 'PAUSED']) })).map(row),
  adgroups: async (acc, q) => (await get(`${idOk(q.campaignId)}/adsets`, { fields: 'id,name,status,daily_budget' })).map((x) => Object.assign(row(x), { campaignId: String(q.campaignId) })),
  ads: async (acc, q) => (await get(`${idOk(q.adsetId)}/ads`, { fields: 'id,name,status' })).map(row),
};

module.exports = { id: 'meta', label: '메타', need: ['META_ACCESS_TOKEN'], ready: () => !!tok(), ops, lookups };
