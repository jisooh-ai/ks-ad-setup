// 계산부 + 서버 실행 경로 점검 (매체 API는 test/mock-media.js 가 대신 받음)
//   npm test
const assert = require('assert');
const C = require('../public/core.js');
const mock = require('./mock-media');

let pass = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('  ok  ' + name); } catch (e) { console.error('FAIL  ' + name + '\n      ' + (e.stack || e.message)); process.exitCode = 1; } };

// api/run.js 를 로컬에서 부르는 도우미 (쿠키 로그인 없이: TEAM_PASSWORD 미설정 = 열림)
function call(handler, method, body, url) {
  return new Promise((resolve) => {
    const req = { method, body, url: url || '/', headers: { 'x-real-ip': '127.0.0.1' } };
    const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(o) { resolve({ code: this.code, j: o }); } };
    handler(req, res);
  });
}
async function exec(plan, { dry } = {}) {
  const run = require('../api/run.js');
  const steps = C.buildSteps(plan), results = {}, out = [];
  for (let i = 0; i < steps.length; i++) {
    const params = C.resolveParams(steps[i].params, results);
    if (!params) { out.push({ step: steps[i], skipped: true }); continue; }
    const r = await call(run, 'POST', { runId: 't', no: i + 1, label: steps[i].label, dry: !!dry, step: Object.assign({}, steps[i], { params }) });
    if (r.code === 200) results[steps[i].key] = r.j.result;
    out.push({ step: steps[i], r });
  }
  return out;
}

(async () => {
  process.env.ALLOWED_IPS = '*';
  process.env.SETUP_LOCAL = '1';   // 로컬 실행으로 취급(로그인 꺼짐 잠금 예외)
  const m = await mock.start();
  Object.assign(process.env, { NAVER_SA_API_BASE: m.url, KAKAO_KEYWORD_API_BASE: m.url, KAKAO_MOMENT_API_BASE: m.url, META_API_BASE: m.url,
    NAVER_SA_API_KEY: 'k', NAVER_SA_SECRET: 's', KAKAO_BIZ_TOKEN: 'kt', META_ACCESS_TOKEN: 'mt' });

  console.log('추적 URL');
  await t('utm 구성(md·mdc 없음), 한글 인코딩, 공백 → _', () => {
    const r = { source: 'naver_powerlink', medium: 'SA', campaign: '{캠페인명}', content: '{소재명}', term: '' };
    const p = C.buildParams(r, { '캠페인명': 'KS 파워링크', '소재명': '카니발 장기렌트' }, {});
    assert.strictEqual(p, 'utm_source=naver_powerlink&utm_medium=SA&utm_campaign=' + encodeURIComponent('KS_파워링크') + '&utm_content=' + encodeURIComponent('카니발_장기렌트'));
    assert.ok(!/md=|mdc=/.test(C.buildParams(C.DEFAULT_RULES.naver_powerlink, {}, {})));
  });
  await t('매체 자동 변수는 인코딩하지 않음 (메타·틱톡·구글)', () => {
    assert.strictEqual(C.buildParams(C.DEFAULT_RULES.meta, {}, {}), 'utm_source=meta&utm_medium={{placement}}&utm_campaign={{campaign.id}}&utm_content={{ad.id}}&utm_term={{adset.id}}');
    assert.ok(C.buildParams(C.DEFAULT_RULES.tiktok, {}, {}).endsWith('utm_campaign=__CAMPAIGN_ID__&utm_content=__CID__&utm_term=__AID__'));
    assert.ok(C.buildParams(C.DEFAULT_RULES.google_ads, {}, {}).endsWith('utm_campaign={campaignid}&utm_content={keyword}&utm_term={adgroupid}'));
  });
  await t('{keyword} 자리에 실제 키워드 넣기 옵션', () => {
    const p = C.buildParams({ source: 'naver_powerlink', medium: 'SA', campaign: 'c', content: '', term: '{keyword}' }, { '키워드': '쏘렌토 리스' }, { literalKeyword: true });
    assert.ok(p.endsWith('utm_term=' + encodeURIComponent('쏘렌토_리스')));
  });
  await t('ID 규칙: 새 캠페인·그룹은 등록 때 앞 단계 ID로, 기존은 입력 ID로, 검색광고 소재 = 키워드', () => {
    const g = C.parseGroups('naver_powerlink', 'A\t리스\t\nB\t렌트\t', 'B\t\t\t\tgrp-old', '');
    const plan = { mode: 'create', brand: 'KS오토플랜', media: 'naver_powerlink', account: '1', landingUrl: 'https://a.com/', campaign: { mode: 'new', name: 'c', channelId: 'bsn-1' }, groups: g.groups };
    const rows = C.buildRows(plan);
    const urlOf = (grp) => rows.find((r) => r.group === grp).url;
    assert.strictEqual(urlOf('A'), 'https://a.com/?utm_source=naver_powerlink&utm_medium=SA&utm_campaign={캠페인ID}&utm_content=' + encodeURIComponent('리스') + '&utm_term={그룹ID}');
    assert.strictEqual(urlOf('B'), 'https://a.com/?utm_source=naver_powerlink&utm_medium=SA&utm_campaign={캠페인ID}&utm_content=' + encodeURIComponent('렌트') + '&utm_term=grp-old');
    const kwA = C.buildSteps(plan).find((s) => s.op === 'createKeywords' && s.params.items[0].keyword === '리스');
    assert.strictEqual(C.resolveParams(kwA.params, { camp: { id: 'cmp-9' }, g1: { id: 'grp-1' } }).items[0].url, 'https://a.com/?utm_source=naver_powerlink&utm_medium=SA&utm_campaign=cmp-9&utm_content=' + encodeURIComponent('리스') + '&utm_term=grp-1');
    assert.strictEqual(C.resolveParams(kwA.params, { camp: { id: 'cmp-9' } }), null);   // 그룹 ID를 모르면 보내지 않음
    const ex = { mode: 'create', brand: 'x', media: 'naver_gfa', landingUrl: 'https://a.com/', campaign: { mode: 'existing', id: '77' }, groups: C.parseGroups('naver_gfa', '', 'A', 'A\t소재1').groups };
    assert.strictEqual(C.buildRows(ex)[0].url, 'https://a.com/?utm_source=naver_gfa&utm_campaign=77&utm_content={소재ID}&utm_term={그룹ID}');
    assert.ok(C.validate(ex).warns.some((w) => /등록한 뒤 실제 ID로/.test(w)));
  });
  await t('랜딩 URL에 ?·#이 있어도 올바르게 붙임', () => {
    assert.strictEqual(C.joinUrl('https://a.com/', 'x=1'), 'https://a.com/?x=1');
    assert.strictEqual(C.joinUrl('https://a.com/p?id=3#top', 'x=1'), 'https://a.com/p?id=3&x=1#top');
  });

  const naverPlan = () => {
    const g = C.parseGroups('naver_powerlink', '그룹명\t키워드\t입찰가\n카니발\t카니발 장기렌트\t500\n카니발\t카니발장기렌트\t\n카니발\t카니발 리스\t\n쏘렌토\t쏘렌토 장기렌트\t300\n쏘렌토\t금지어\t', '카니발\t30,000\t200\n쏘렌토\t\t150', '카니발\t카니발 장기렌트 KS오토플랜\t최대 60개월, 5년 이상 된 법인');
    return { plan: { mode: 'create', brand: 'KS오토플랜', media: 'naver_powerlink', account: '1234567', landingUrl: 'https://www.ks-rentcar.com/', off: true,
      campaign: { mode: 'new', name: '테스트 캠페인', dailyBudget: 100000, channelId: 'bsn-1' }, groups: g.groups }, errors: g.errors };
  };

  console.log('표 읽기·점검');
  await t('붙여넣기 표 → 그룹·키워드·소재, 머리글 줄 무시, 쉼표 금액', () => {
    const { plan, errors } = naverPlan();
    assert.deepStrictEqual(errors, []);
    assert.strictEqual(plan.groups.length, 2);
    assert.strictEqual(plan.groups[0].dailyBudget, 30000); assert.strictEqual(plan.groups[0].bid, 200);
    assert.strictEqual(plan.groups[0].keywords.length, 3); assert.strictEqual(plan.groups[0].ads.length, 1);
    assert.strictEqual(plan.groups[1].dailyBudget, null);
  });
  await t('중복 키워드 제거(공백 무시) · 입찰가 단위 오류', () => {
    const { plan } = naverPlan();
    plan.groups[1].keywords[0].bid = 305;
    const v = C.validate(plan);
    assert.strictEqual(v.removed, 1); assert.strictEqual(plan.groups[0].keywords.length, 2);
    assert.ok(v.errors.some((e) => /쏘렌토 장기렌트.*10원 단위/.test(e)));
  });
  await t('필수값 누락을 잡음', () => {
    const v = C.validate({ mode: 'create', brand: '', media: 'naver_powerlink', account: 'abc', landingUrl: 'ks-rentcar.com', campaign: { mode: 'new', name: '' }, groups: [] });
    ['브랜드', '랜딩 URL', '캠페인 이름', '광고계정', '하나 이상'].forEach((w) => assert.ok(v.errors.some((e) => e.includes(w)), w));
  });

  console.log('네이버 파워링크 실행');
  await t('미리보기(dry)는 매체에 아무것도 보내지 않음', async () => {
    const { plan } = naverPlan(); C.validate(plan);
    const before = m.seen.length;
    const out = await exec(plan, { dry: true });
    assert.strictEqual(m.seen.length, before);
    assert.ok(out.every((o) => o.r && o.r.code === 200 && o.r.j.dry));
    assert.ok(out[0].r.j.calls[0].url.endsWith('/ncc/campaigns'));
  });
  await t('SETUP_LIVE 가 꺼져 있으면 실제 등록 거부', async () => {
    const { plan } = naverPlan(); C.validate(plan);
    const out = await exec(plan);
    assert.strictEqual(out[0].r.code, 403); assert.ok(out.slice(1).every((o) => o.skipped || o.r.code === 403));
  });
  process.env.SETUP_LIVE = '1';
  await t('캠페인 → 그룹 → 키워드 → 소재 순서로 등록, ID 연결, OFF는 캠페인만', async () => {
    const { plan } = naverPlan(); C.validate(plan);
    const from = m.seen.length;
    const out = await exec(plan);
    assert.ok(out.every((o) => o.r && o.r.code === 200), JSON.stringify(out.filter((o) => !o.r || o.r.code !== 200).map((o) => o.r && o.r.j)));
    const seen = m.seen.slice(from), posts = seen.filter((s) => s.method === 'POST');
    assert.deepStrictEqual(posts.map((s) => s.path), ['/ncc/campaigns', '/ncc/adgroups', '/ncc/keywords', '/ncc/ads', '/ncc/adgroups', '/ncc/keywords']);
    assert.deepStrictEqual(posts[0].body, { customerId: 1234567, campaignTp: 'WEB_SITE', name: '테스트 캠페인', useDailyBudget: true, dailyBudget: 100000 });
    const put = seen.filter((s) => s.method === 'PUT');
    assert.strictEqual(put.length, 1); assert.strictEqual(put[0].query.fields, 'userLock'); assert.strictEqual(put[0].body.userLock, true);
    const campId = out[0].r.j.result.id;
    assert.strictEqual(posts[1].body.nccCampaignId, campId); assert.strictEqual(posts[1].body.pcChannelId, 'bsn-1'); assert.strictEqual(posts[1].body.bidAmt, 200);
    assert.strictEqual(posts[2].query.nccAdgroupId, out[1].r.j.result.id);
    const kw = posts[2].body;
    assert.deepStrictEqual([kw[0].keyword, kw[0].bidAmt, kw[0].useGroupBidAmt, kw[0].userLock], ['카니발 장기렌트', 500, false, false]);
    assert.strictEqual(kw[1].useGroupBidAmt, true);
    const gid = out[1].r.j.result.id;
    assert.strictEqual(kw[0].links.pc.final, 'https://www.ks-rentcar.com/?utm_source=naver_powerlink&utm_medium=SA&utm_campaign=' + campId + '&utm_content=' + encodeURIComponent('카니발_장기렌트') + '&utm_term=' + gid);
    assert.strictEqual(posts[3].body.ad.pc.final, 'https://www.ks-rentcar.com/?utm_source=naver_powerlink&utm_medium=SA&utm_campaign=' + campId + '&utm_term=' + gid);   // 텍스트 소재 URL에는 키워드 없음
    assert.strictEqual(posts[3].body.type, 'TEXT_45'); assert.strictEqual(posts[3].body.ad.headline, '카니발 장기렌트 KS오토플랜');
    assert.ok(posts.every((s) => s.headers['x-customer'] === '1234567' && s.headers['x-signature']));
    const last = out[out.length - 1].r.j.result;
    assert.strictEqual(last.count, 1); assert.strictEqual(last.rejected[0].keyword, '금지어');
  });
  await t('키워드 250개는 100개씩 3번에 나눠 등록', () => {
    const rows = Array.from({ length: 250 }, (_, i) => 'G\t키워드' + i).join('\n');
    const plan = { mode: 'create', brand: 'KS오토플랜', media: 'naver_powerlink', account: '1', landingUrl: 'https://a.com/', campaign: { mode: 'existing', id: 'cmp-1' }, groups: C.parseGroups('naver_powerlink', rows, 'G\t\t\t\tgrp-9', '').groups };
    const steps = C.buildSteps(plan);
    assert.deepStrictEqual(steps.map((s) => [s.op, s.params.items.length, s.params.off, s.params.adgroupId]), [['createKeywords', 100, true, 'grp-9'], ['createKeywords', 100, true, 'grp-9'], ['createKeywords', 50, true, 'grp-9']]);
  });
  await t('앞 단계가 실패하면 뒤 단계는 건너뜀', async () => {
    const { plan } = naverPlan(); C.validate(plan);
    process.env.SETUP_MAX_DAILY_BUDGET = '50000';
    const out = await exec(plan);
    delete process.env.SETUP_MAX_DAILY_BUDGET;
    assert.strictEqual(out[0].r.code, 400); assert.ok(/상한/.test(out[0].r.j.error)); assert.ok(out.slice(1).every((o) => o.skipped));
  });
  await t('ON/OFF·일예산 변경: 현재 값 조회 후 해당 칸만 PUT', async () => {
    const from = m.seen.length;
    const out = await exec({ mode: 'change', brand: 'KS오토플랜', media: 'naver_powerlink', account: '1234567', changes: [{ type: 'campaign', id: 'cmp-1', name: 'A', on: false, dailyBudget: 70000 }] });
    assert.ok(out.every((o) => o.r.code === 200));
    const put = m.seen.slice(from).filter((s) => s.method === 'PUT');
    assert.deepStrictEqual(put.map((s) => [s.path, s.query.fields]), [['/ncc/campaigns/cmp-1', 'budget'], ['/ncc/campaigns/cmp-1', 'userLock']]);
    assert.strictEqual(put[0].body.dailyBudget, 70000); assert.strictEqual(put[0].body.name, '현재값'); assert.strictEqual(put[1].body.userLock, true);
  });

  console.log('카카오');
  await t('키워드광고: 캠페인(OFF) → 그룹 → 키워드(입찰·랜딩 URL)', async () => {
    const g = C.parseGroups('kakao_keyword', 'K1\t장기렌트\t400\nK1\t리스', 'K1\t50000\t300', '');
    const from = m.seen.length;
    const out = await exec({ mode: 'create', brand: '한국', media: 'kakao_keyword', account: '777', landingUrl: 'https://a.com/', off: true, campaign: { mode: 'new', name: '카카오 캠페인', dailyBudget: 60000, channelId: '55', traceUrl: false }, groups: g.groups });
    assert.ok(out.every((o) => o.r.code === 200), JSON.stringify(out.map((o) => o.r.j)));
    const seen = m.seen.slice(from);
    assert.deepStrictEqual(seen.map((s) => s.method + ' ' + s.path.replace(/\d+/g, 'N')), ['POST /openapi/vN/campaigns', 'PATCH /openapi/vN/campaigns/N/onOff', 'POST /openapi/vN/adGroups', 'POST /openapi/vN/keywords/individual']);
    assert.deepStrictEqual(seen[0].body, { bizChannelId: 55, name: '카카오 캠페인', dailyBudgetAmount: 60000, traceUrl: false });
    assert.strictEqual(seen[1].body.config, 'OFF');
    const ik = seen[3].body.individualKeywords;
    assert.deepStrictEqual(ik[0].bidStrategy, { type: 'MANUAL', bidAmount: 400 }); assert.deepStrictEqual(ik[1].bidStrategy, { type: 'AD_GROUP', bidAmount: null });
    assert.ok(ik[0].landingInfo.rspvLandingUrl.includes('utm_source=kakao_keyword&utm_medium=keyword'));
    assert.strictEqual(seen[3].headers.adaccountid, '777');
  });
  await t('모먼트: 구조 생성 단계 없음, ON/OFF·일예산만', async () => {
    assert.deepStrictEqual(C.buildSteps({ mode: 'create', media: 'kakao_moment', account: '1', campaign: { mode: 'new', name: 'x' }, groups: [{ name: 'g', keywords: [], ads: [] }] }), []);
    const v = C.validate({ mode: 'change', brand: 'KS오토플랜', media: 'kakao_moment', changes: [{ type: 'campaign', id: '5', name: 'c', dailyBudget: 30000 }] });
    assert.ok(v.errors.some((e) => /50,000원 이상/.test(e)));
    const from = m.seen.length;
    const out = await exec({ mode: 'change', brand: 'KS오토플랜', media: 'kakao_moment', account: '888', changes: [{ type: 'adgroup', id: '1234', name: 'g', on: true, dailyBudget: 50000 }] });
    assert.ok(out.every((o) => o.r.code === 200));
    assert.deepStrictEqual(m.seen.slice(from).map((s) => [s.method, s.path, s.body]), [['PUT', '/openapi/v4/adGroups/dailyBudgetAmount', { id: 1234, dailyBudgetAmount: 50000 }], ['PUT', '/openapi/v4/adGroups/onOff', { id: 1234, config: 'ON' }]]);
  });

  console.log('메타');
  await t('캠페인 생성(PAUSED) → 광고세트 복제 → 광고 복제 → URL 매개변수', async () => {
    const g = C.parseGroups('meta', '', '세트A\t50000\t\t111', '세트A\t광고1\t222');
    const from = m.seen.length;
    const out = await exec({ mode: 'create', brand: '화물다이렉트플랜', media: 'meta', account: '99', off: true, applyUrlTags: true, campaign: { mode: 'new', name: '[화물] 테스트', objective: 'OUTCOME_LEADS', startDate: '2026-12-10' }, groups: g.groups });
    assert.ok(out.every((o) => o.r.code === 200), JSON.stringify(out.map((o) => o.r.j)));
    const posts = m.seen.slice(from).filter((s) => s.method === 'POST');
    assert.strictEqual(posts[0].path, '/v25.0/act_99/campaigns');
    assert.deepStrictEqual(posts[0].body, { name: '[화물] 테스트', objective: 'OUTCOME_LEADS', status: 'PAUSED', special_ad_categories: '[]', is_adset_budget_sharing_enabled: 'false' });
    assert.strictEqual(posts[1].path, '/v25.0/111/copies'); assert.strictEqual(posts[1].body.campaign_id, out[0].r.j.result.id); assert.strictEqual(posts[1].body.status_option, 'PAUSED'); assert.strictEqual(posts[1].body.start_time, '2026-12-10T00:00:00+0900');
    assert.deepStrictEqual(posts[2].body, { name: '세트A', daily_budget: '50000', status: 'ACTIVE' });   // 새 캠페인이 OFF라 광고세트는 켜 둠
    assert.strictEqual(posts[3].path, '/v25.0/222/copies'); assert.strictEqual(posts[3].body.adset_id, out[1].r.j.result.id);
    const cr = posts.find((s) => s.path.endsWith('/adcreatives'));
    assert.strictEqual(cr.body.url_tags, 'utm_source=meta&utm_medium={{placement}}&utm_campaign={{campaign.id}}&utm_content={{ad.id}}&utm_term={{adset.id}}');
    assert.ok(JSON.parse(cr.body.object_story_spec).link_data);
    assert.ok(posts.every((s) => s.headers.authorization === 'Bearer mt' && !/access_token/.test(JSON.stringify(s.query))));
  });

  await t('메타 캠페인 예산 + 광고세트 예산 동시 입력 거부 · 카카오 키워드 OFF는 20개씩', () => {
    const g = C.parseGroups('meta', '', '세트A\t50000\t\t111', '');
    const v = C.validate({ mode: 'create', brand: 'x', media: 'meta', account: '99', campaign: { mode: 'new', name: 'c', objective: 'OUTCOME_LEADS', dailyBudget: 100000 }, groups: g.groups });
    assert.ok(v.errors.some((e) => /둘 중 하나만/.test(e)));
    const rows = Array.from({ length: 45 }, (_, i) => 'G\t키워드' + i).join('\n');
    const kp = { mode: 'create', brand: 'x', media: 'kakao_keyword', account: '1', landingUrl: 'https://a.com/', off: true, campaign: { mode: 'existing', id: '5' }, groups: C.parseGroups('kakao_keyword', rows, 'G\t\t\t\t77', '').groups };
    assert.deepStrictEqual(C.buildSteps(kp).map((s) => s.params.items.length), [20, 20, 5]);
  });

  console.log('안전장치·내보내기');
  await t('허용 계정·실행 권한·알 수 없는 작업 거부', async () => {
    const run = require('../api/run.js');
    process.env.SETUP_ACCOUNTS = 'naver:1234567';
    let r = await call(run, 'POST', { step: { media: 'naver', op: 'setStatus', account: '999', params: { type: 'campaign', id: 'cmp-1', on: false } } });
    assert.strictEqual(r.code, 400); assert.ok(/허용되지 않은 광고계정/.test(r.j.error));
    delete process.env.SETUP_ACCOUNTS;
    r = await call(run, 'POST', { dry: true, step: { media: 'naver', op: 'createKeywords', account: '1', params: { adgroupId: 'grp-1', items: [{ keyword: 'x', url: 'https://a.com/?utm_term=__KS_GROUP_ID__' }] } } });
    assert.strictEqual(r.code, 400); assert.ok(/자리 표시/.test(r.j.error));
    r = await call(run, 'POST', { step: { media: 'naver', op: 'constructor', account: '1', params: {} } });
    assert.strictEqual(r.code, 400);
    r = await call(run, 'POST', { step: { media: 'naver', op: 'setStatus', account: '1', params: { type: 'campaign', id: '../x', on: true } } });
    assert.strictEqual(r.code, 400);
    delete process.env.SETUP_LOCAL;   // 배포(로그인 꺼짐)에서는 실제 등록·조회 거부
    r = await call(run, 'POST', { step: { media: 'naver', op: 'setStatus', account: '1', params: { type: 'campaign', id: 'cmp-1', on: true } } });
    assert.strictEqual(r.code, 403); assert.ok(/로그인이 꺼져/.test(r.j.error));
    r = await call(run, 'POST', { dry: true, step: { media: 'naver', op: 'setStatus', account: '1', params: { type: 'campaign', id: 'cmp-1', on: true } } });
    assert.strictEqual(r.code, 200);   // 미리보기는 됨
    process.env.TEAM_PASSWORD = 'x'; assert.strictEqual(require('../lib/ops').openLocked(), false); delete process.env.TEAM_PASSWORD;
    process.env.SETUP_LOCAL = '1';
    process.env.SETUP_ADMINS = '형지수';
    r = await call(run, 'POST', { step: { media: 'naver', op: 'setStatus', account: '1', params: { type: 'campaign', id: 'cmp-1', on: true } } });
    assert.strictEqual(r.code, 403);
    delete process.env.SETUP_ADMINS;
  });
  await t('세팅 시트·구글 애즈 에디터 CSV', () => {
    const { plan } = naverPlan(); C.validate(plan);
    const sh = C.exportSheets(plan);
    assert.deepStrictEqual(sh.map((s) => s.name), ['요약', '구조', '광고그룹', '추적URL규칙']);
    assert.strictEqual(sh[1].rows.length, 1 + 4 + 1);   // 머리글 + 키워드 4 + 소재 1
    const gp = { mode: 'create', brand: 'KS오토플랜', media: 'google_ads', landingUrl: 'https://a.com/', off: true, matchType: 'Phrase', campaign: { mode: 'new', name: 'G 검색', dailyBudget: 30000 }, groups: C.parseGroups('google_ads', 'A\t장기렌트, 리스\t500', '', '').groups };
    const rows = C.googleEditorRows(gp);
    assert.strictEqual(rows[1][4], 'utm_source=google_ads&utm_medium=SA&utm_campaign={campaignid}&utm_content={keyword}&utm_term={adgroupid}');
    assert.deepStrictEqual(rows[3].slice(5, 12), ['A', '', 500, '장기렌트, 리스', 'Phrase', 'https://a.com/', 'Enabled']);
    assert.ok(C.csv(rows).includes('"장기렌트, 리스"'));
  });

  m.srv.close();
  console.log(`\n${pass}개 통과${process.exitCode ? ' · 실패 있음' : ''}`);
})();
