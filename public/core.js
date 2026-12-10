/* KS 광고 세팅 자동화 — 계산부 (화면·테스트 공용)
 * 세팅안(plan) → 추적 URL → 실행 단계(steps) · 내보내기 표
 * 업무 규칙(매체 코드·UTM 구성)은 아래 MEDIA·DEFAULT_RULES 에만 있고, 화면 '추적 URL 규칙'에서 바꿀 수 있음 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KSCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var BRANDS = ['한국', '무보증', '캐피탈', 'KS오토플랜', '저신용', '차끗', '화물다이렉트플랜', '차올라'];

  /* id = 매체 코드(utm_source 값, 원장 utm 판정표에 있는 값). api = 서버 커넥터 이름(없으면 파일 내보내기 전용)
   * create: API로 구조 생성 가능 / change: API로 ON·OFF·예산 변경 가능 / kw: 키워드 매체 / place: 추적값을 넣는 위치 */
  var MEDIA = [
    { id: 'naver_powerlink', label: '네이버 파워링크', api: 'naver', create: true, change: true, kw: true, group: '광고그룹', place: 'url', placeLabel: '키워드·소재 연결 URL', bidStep: 10, bidMin: 70, bidMax: 100000, batch: 100 },
    { id: 'kakao_keyword', label: '카카오 키워드광고', api: 'kakaokw', create: true, change: true, kw: true, group: '광고그룹', place: 'url', placeLabel: '키워드 랜딩 URL', batch: 100 },
    { id: 'meta', label: '메타', api: 'meta', create: true, change: true, kw: false, group: '광고세트', place: 'params', placeLabel: '광고 › 추적 › URL 매개변수' },
    { id: 'kakao_moment', label: '카카오모먼트', api: 'kakao', create: false, change: true, kw: false, group: '광고그룹', place: 'url', placeLabel: '소재 랜딩 URL' },
    { id: 'google_ads', label: '구글 애즈', api: '', create: false, change: false, kw: true, group: '광고그룹', place: 'params', placeLabel: '캠페인 URL 옵션 › 최종 URL 접미사' },
    { id: 'naver_gfa', label: '네이버 GFA', api: '', create: false, change: false, kw: false, group: '광고그룹', place: 'url', placeLabel: '소재 랜딩 URL' },
    { id: 'tiktok', label: '틱톡', api: '', create: false, change: false, kw: false, group: '광고그룹', place: 'params', placeLabel: '목적지 › URL 파라미터' },
    { id: 'daangn', label: '당근', api: '', create: false, change: false, kw: false, group: '광고그룹', place: 'url', placeLabel: '랜딩 URL' },
    { id: 'kakao_friendtalk', label: '카카오 친구톡', api: '', create: false, change: false, kw: false, group: '메시지', place: 'url', placeLabel: '버튼 랜딩 URL' },
  ];
  function mediaOf(id) { for (var i = 0; i < MEDIA.length; i++) if (MEDIA[i].id === id) return MEDIA[i]; return null; }

  /* 추적 URL 규칙 기본값 — UTM 빌더 규칙은 따르지 않음(2026-12-09 사용자 결정), utm_source는 원장 판정표에 있는 값
   * 구성(2026-12-10 사용자 결정): utm_source=광고매체 · utm_medium=노출지면 · utm_campaign=캠페인 ID · utm_content=소재(광고) ID · utm_term=그룹 ID
   * {캠페인ID} {그룹ID} {소재ID}: API 등록 때 앞 단계에서 받은 ID(기존 캠페인·그룹은 입력한 ID)로 바뀜. 모르면 세팅 시트에 그대로 남아 등록 후 직접 바꿈
   * {캠페인명} {그룹명} {소재명} {키워드} 도 쓸 수 있음. 그 밖의 {…}·{{…}}·__…__ 는 매체 자동 변수라 그대로 둠
   * 메타·구글·틱톡은 매체 자동 변수로 ID를 넣음
   * 검색광고(네이버·카카오 키워드·구글)는 소재 = 개별 키워드 → utm_content 에 키워드(2026-12-10 사용자 결정) */
  var DEFAULT_RULES = {
    naver_powerlink: { source: 'naver_powerlink', medium: 'SA', campaign: '{캠페인ID}', content: '{키워드}', term: '{그룹ID}' },
    kakao_keyword: { source: 'kakao_keyword', medium: 'keyword', campaign: '{캠페인ID}', content: '{키워드}', term: '{그룹ID}' },
    meta: { source: 'meta', medium: '{{placement}}', campaign: '{{campaign.id}}', content: '{{ad.id}}', term: '{{adset.id}}' },
    kakao_moment: { source: 'kakao_moment', medium: '{placement_id}', campaign: '{캠페인ID}', content: '{소재ID}', term: '{그룹ID}' },
    google_ads: { source: 'google_ads', medium: 'SA', campaign: '{campaignid}', content: '{keyword}', term: '{adgroupid}' },
    naver_gfa: { source: 'naver_gfa', medium: '', campaign: '{캠페인ID}', content: '{소재ID}', term: '{그룹ID}' },
    tiktok: { source: 'tiktok', medium: '__PLACEMENT__', campaign: '__CAMPAIGN_ID__', content: '__CID__', term: '__AID__' },
    daangn: { source: 'daangn', medium: '', campaign: '{캠페인ID}', content: '{소재ID}', term: '{그룹ID}' },
    kakao_friendtalk: { source: 'kakao_friendtalk', medium: '', campaign: '{캠페인ID}', content: '{소재ID}', term: '{그룹ID}' },
  };
  function rulesWith(over) {
    var out = {};
    Object.keys(DEFAULT_RULES).forEach(function (k) {
      out[k] = Object.assign({}, DEFAULT_RULES[k], over && over[k] ? over[k] : {});
    });
    return out;
  }

  /* ---------- 추적 URL ---------- */
  var MACRO = /\{\{[^{}]+\}\}|\{[A-Za-z_][A-Za-z0-9_.]*\}|__[A-Z0-9_]+__/g;
  /** 값 인코딩 — 공백은 _, 한글 등은 URL 인코딩, 매체 자동 변수는 그대로 */
  function encVal(v) {
    var s = String(v == null ? '' : v).trim().replace(/\s+/g, '_');
    var out = '', last = 0, m;
    MACRO.lastIndex = 0;
    while ((m = MACRO.exec(s))) { out += encodeURIComponent(s.slice(last, m.index)) + m[0]; last = m.index + m[0].length; }
    return out + encodeURIComponent(s.slice(last));
  }
  /* ID 자리 표시 — 아직 모르는 ID는 이 표시로 남겨 두었다가 등록 때(resolveParams) 실제 ID로 바꿈. 화면·시트에는 {캠페인ID}처럼 보임 */
  var ID_MARK = { '캠페인ID': '__KS_CAMPAIGN_ID__', '그룹ID': '__KS_GROUP_ID__', '소재ID': '__KS_AD_ID__' };
  var ID_MARK_RE = /__KS_(CAMPAIGN|GROUP|AD)_ID__/g, ID_NAME = { CAMPAIGN: '캠페인ID', GROUP: '그룹ID', AD: '소재ID' };
  /** vars 값이 null·undefined 면 ID는 자리 표시, 나머지는 빈칸. '' 이면 빈칸(파라미터가 빠짐) */
  function fill(tpl, vars) {
    return String(tpl || '').replace(/\{(캠페인명|그룹명|소재명|키워드|캠페인ID|그룹ID|소재ID)\}/g, function (_, k) { return vars[k] == null ? (ID_MARK[k] || '') : String(vars[k]); });
  }
  /** 자리 표시를 ids = {캠페인ID, 그룹ID, 소재ID} 값으로 바꿈(값이 없으면 그대로) */
  function putIds(str, ids) {
    return String(str).replace(ID_MARK_RE, function (mk, k) { var v = ids && ids[ID_NAME[k]]; return v == null || v === '' ? mk : encodeURIComponent(String(v)); });
  }
  /** 화면·시트 표시용: 자리 표시 → {캠페인ID} */
  function showIds(str) { return String(str).replace(ID_MARK_RE, function (_, k) { return '{' + ID_NAME[k] + '}'; }); }
  var hasIdMark = function (str) { ID_MARK_RE.lastIndex = 0; return ID_MARK_RE.test(String(str)); };
  /** vars = {캠페인명, 그룹명, 소재명, 키워드}. opt.literalKeyword: {keyword} 자리에 실제 키워드를 넣음 */
  function buildParams(rule, vars, opt) {
    var term = rule.term || '';
    if (opt && opt.literalKeyword && vars['키워드']) term = term.replace(/\{keyword\}/g, vars['키워드']);
    var content = fill(rule.content, vars);
    var parts = [['utm_source', rule.source], ['utm_medium', fill(rule.medium, vars)], ['utm_campaign', fill(rule.campaign, vars)], ['utm_content', content]];
    if (term) parts.push(['utm_term', fill(term, vars)]);
    return parts.filter(function (p) { return p[1] !== ''; }).map(function (p) { return p[0] + '=' + encVal(p[1]); }).join('&');
  }
  function joinUrl(landing, params) {
    var u = String(landing || '').trim(); if (!u) return '';
    var hash = ''; var hi = u.indexOf('#'); if (hi >= 0) { hash = u.slice(hi); u = u.slice(0, hi); }
    return u + (u.indexOf('?') >= 0 ? (/[?&]$/.test(u) ? '' : '&') : '?') + params + hash;
  }

  /* ---------- 붙여넣기 표 읽기 ---------- */
  /** 엑셀에서 복사한 표(탭 구분). 탭이 없으면 쉼표 구분. 빈 줄 제외 */
  function parseTable(text) {
    return String(text || '').split(/\r?\n/).map(function (line) {
      if (!line.trim()) return null;
      var cells = line.indexOf('\t') >= 0 ? line.split('\t') : line.split(',');
      return cells.map(function (c) { return c.trim(); });
    }).filter(Boolean);
  }
  function toNum(v) {
    var s = String(v == null ? '' : v).replace(/[,\s원₩]/g, '');
    if (s === '') return null;
    var n = Number(s); return isFinite(n) ? n : NaN;
  }
  var HEAD = /^(그룹|광고그룹|광고세트|그룹명|광고세트명|메시지)$/;
  /**
   * 표 3개 → groups
   *  structText: 그룹명 | 키워드 | 키워드 입찰가           (키워드 매체)
   *  groupText : 그룹명 | 일예산 | 기본 입찰가 | 템플릿 ID | 기존 ID
   *  adText    : 그룹명 | 제목 | 설명            (네이버 소재)  /  광고세트명 | 광고명 | 템플릿 광고 ID  (메타)
   */
  function parseGroups(media, structText, groupText, adText) {
    var m = mediaOf(media) || {}, map = {}, order = [], errs = [];
    function g(name) {
      var k = name.trim(); if (!k) return null;
      if (!map[k]) { map[k] = { name: k, existingId: '', dailyBudget: null, bid: null, templateId: '', keywords: [], ads: [] }; order.push(k); }
      return map[k];
    }
    parseTable(groupText).forEach(function (r, i) {
      if (i === 0 && HEAD.test(r[0])) return;
      var x = g(r[0] || ''); if (!x) { errs.push('그룹 설정 ' + (i + 1) + '번째 줄: 그룹명이 비었습니다.'); return; }
      var b = toNum(r[1]), bid = toNum(r[2]);
      if (b !== b || bid !== bid) errs.push('그룹 설정 "' + x.name + '": 일예산·입찰가는 숫자여야 합니다.');
      x.dailyBudget = b === b ? b : null; x.bid = bid === bid ? bid : null;
      x.templateId = (r[3] || '').replace(/\s/g, ''); x.existingId = (r[4] || '').replace(/\s/g, '');
    });
    if (m.kw) parseTable(structText).forEach(function (r, i) {
      if (i === 0 && HEAD.test(r[0])) return;
      var x = g(r[0] || ''); if (!x || !r[1]) { errs.push('키워드 ' + (i + 1) + '번째 줄: 그룹명과 키워드가 모두 있어야 합니다.'); return; }
      var bid = toNum(r[2]); if (bid !== bid) { errs.push('키워드 "' + r[1] + '": 입찰가는 숫자여야 합니다.'); bid = null; }
      x.keywords.push({ keyword: r[1], bid: bid });
    });
    parseTable(adText).forEach(function (r, i) {
      if (i === 0 && HEAD.test(r[0])) return;
      var x = g(r[0] || ''); if (!x) { errs.push('소재 ' + (i + 1) + '번째 줄: 그룹명이 비었습니다.'); return; }
      if (media === 'naver_powerlink') x.ads.push({ name: r[1] || '', headline: r[1] || '', description: r[2] || '' });
      else x.ads.push({ name: r[1] || '', templateId: (r[2] || '').replace(/\s/g, '') });
    });
    return { groups: order.map(function (k) { return map[k]; }), errors: errs };
  }

  /* ---------- 점검 ---------- */
  var kwKey = function (s) { return String(s).replace(/\s+/g, '').toLowerCase(); };
  /** 중복 키워드 제거(같은 그룹 안, 공백·대소문자 무시) + 오류·주의 목록 */
  function validate(plan, rules) {
    var m = mediaOf(plan.media), errors = [], warns = [], removed = 0;
    if (!m) return { errors: ['매체를 고르세요.'], warns: [], removed: 0 };
    if (!plan.brand) errors.push('브랜드를 고르세요.');
    if (plan.mode === 'change') {
      if (!m.change) errors.push(m.label + '은(는) API로 ON/OFF·예산을 바꿀 수 없습니다.');
      if (!(plan.changes || []).length) errors.push('바꿀 대상을 하나 이상 고르세요.');
      (plan.changes || []).forEach(function (c) {
        if (c.dailyBudget != null && (c.dailyBudget !== c.dailyBudget || c.dailyBudget < 0)) errors.push('"' + c.name + '": 일예산은 0 이상의 숫자여야 합니다.');
        if (plan.media === 'kakao_moment' && c.dailyBudget != null) {
          var min = c.type === 'campaign' ? 50000 : 10000;
          if (c.dailyBudget < min || c.dailyBudget % 10) errors.push('"' + c.name + '": 카카오모먼트 ' + (c.type === 'campaign' ? '캠페인' : '광고그룹') + ' 일예산은 ' + min.toLocaleString('ko-KR') + '원 이상, 10원 단위입니다.');
        }
      });
      return { errors: errors, warns: warns, removed: 0 };
    }
    var c = plan.campaign || {};
    if (m.place === 'url' && !/^https?:\/\/\S+$/.test(plan.landingUrl || '')) errors.push('랜딩 URL을 https:// 부터 입력하세요.');
    if (c.mode === 'existing' ? !c.id : !c.name) errors.push(c.mode === 'existing' ? '기존 캠페인을 고르세요.' : '새 캠페인 이름을 입력하세요.');
    if (c.dailyBudget != null && c.dailyBudget !== c.dailyBudget) errors.push('캠페인 일예산은 숫자여야 합니다.');
    if (c.startDate && c.endDate && c.endDate < c.startDate) errors.push('종료일이 시작일보다 빠릅니다.');
    if (m.api && m.create) {
      if (!/^(act_)?\d+$/.test(plan.account || '')) errors.push('광고계정 ID를 숫자로 입력하세요.');
      if (plan.media !== 'meta' && c.mode !== 'existing' && plan.media === 'kakao_keyword' && !c.channelId) errors.push('카카오 키워드광고: 새 캠페인에는 비즈채널이 필요합니다.');
      if (plan.media === 'meta' && c.mode !== 'existing' && !c.objective) errors.push('메타: 새 캠페인의 목표를 고르세요.');
    }
    if (!(plan.groups || []).length) errors.push(m.group + '을(를) 하나 이상 입력하세요.');
    var names = {};
    (plan.groups || []).forEach(function (g) {
      if (names[g.name]) errors.push(m.group + ' 이름이 겹칩니다: ' + g.name); names[g.name] = 1;
      if (plan.media === 'naver_powerlink' && !g.existingId && !c.channelId) errors.push('네이버: 새 광고그룹 "' + g.name + '"에는 비즈채널이 필요합니다.');
      if (plan.media === 'meta' && c.mode !== 'existing' && c.dailyBudget != null && g.dailyBudget != null) errors.push('메타: 캠페인 일예산(캠페인 예산 방식)을 넣으면 광고세트 "' + g.name + '"에는 일예산을 넣을 수 없습니다. 둘 중 하나만 입력하세요.');
      if (plan.media === 'meta' && !g.existingId && !g.templateId && !c.templateId) errors.push('메타: 광고세트 "' + g.name + '"의 복제 원본(템플릿 광고세트 ID)이 없습니다.');
      if (m.bidStep && g.bid != null && (g.bid < m.bidMin || g.bid > m.bidMax || g.bid % m.bidStep)) errors.push('"' + g.name + '" 기본 입찰가: ' + m.bidMin + '~' + m.bidMax.toLocaleString('ko-KR') + '원, ' + m.bidStep + '원 단위');
      var seen = {}, keep = [];
      g.keywords.forEach(function (k) {
        var key = kwKey(k.keyword);
        if (seen[key]) { removed++; return; } seen[key] = 1; keep.push(k);
        if (m.bidStep && k.bid != null && (k.bid < m.bidMin || k.bid > m.bidMax || k.bid % m.bidStep)) errors.push('키워드 "' + k.keyword + '" 입찰가: ' + m.bidMin + '~' + m.bidMax.toLocaleString('ko-KR') + '원, ' + m.bidStep + '원 단위');
      });
      g.keywords = keep;
      g.ads.forEach(function (a) {
        if (plan.media === 'naver_powerlink' && (!a.headline || !a.description)) errors.push('네이버 소재 "' + g.name + '": 제목과 설명이 모두 있어야 합니다.');
        if (plan.media === 'meta' && !a.templateId) errors.push('메타 광고 "' + (a.name || g.name) + '": 복제 원본(템플릿 광고 ID)이 없습니다.');
      });
      if (m.kw && !g.keywords.length && !g.ads.length && g.existingId) warns.push('"' + g.name + '": 추가할 키워드·소재가 없습니다.');
    });
    if (removed) warns.push('같은 그룹 안 중복 키워드 ' + removed + '개를 뺐습니다(공백·대소문자 무시).');
    var rule = (rules || rulesWith())[plan.media] || {};
    if (!(m.api && m.create) && /\{(캠페인ID|그룹ID|소재ID)\}/.test(rule.campaign + rule.content + rule.term)) warns.push(m.label + ': 세팅 시트 URL의 {캠페인ID}·{그룹ID}·{소재ID}는 매체에 등록한 뒤 실제 ID로 바꿔 넣어야 합니다.');
    if (m.api && !m.create) warns.push(m.label + '은(는) API 구조 생성을 지원하지 않아 세팅 시트(파일)로 내보냅니다.');
    if (!m.api) warns.push(m.label + '은(는) API 연결 대상이 아니어서 파일로 내보냅니다.');
    return { errors: errors, warns: warns, removed: removed };
  }

  /* ---------- 구조 행 (미리보기·내보내기 공용) ---------- */
  function campaignName(plan) { var c = plan.campaign || {}; return c.name || c.existingName || c.id || ''; }
  /** 한 줄 = 키워드 또는 소재 1개(없으면 그룹 1줄). url = 넣을 값(전체 URL 또는 매개변수) */
  function buildRows(plan, rules) {
    var m = mediaOf(plan.media), rule = (rules || rulesWith())[plan.media], rows = [], camp = campaignName(plan), c = plan.campaign || {};
    var opt = { literalKeyword: !!plan.literalKeyword };
    var campIdV = c.mode === 'existing' && c.id ? c.id : undefined, adIdV = m.kw && m.api ? '' : undefined;   // 검색광고 API 매체의 소재 ID는 미확정 → 비움
    function track(vars, g) {
      vars['캠페인ID'] = campIdV; vars['그룹ID'] = g.existingId || undefined; vars['소재ID'] = adIdV;
      var p = buildParams(rule, vars, opt);
      return showIds(m.place === 'params' ? p : joinUrl(plan.landingUrl, p));
    }
    (plan.groups || []).forEach(function (g) {
      var n = 0;
      g.keywords.forEach(function (k) {
        n++;
        rows.push({ campaign: camp, group: g.name, kind: '키워드', name: k.keyword, bid: k.bid != null ? k.bid : g.bid, groupBudget: g.dailyBudget, url: track({ '캠페인명': camp, '그룹명': g.name, '소재명': k.keyword, '키워드': k.keyword }, g) });
      });
      g.ads.forEach(function (a) {
        n++;
        var nm = a.name || a.headline || g.name;
        rows.push({ campaign: camp, group: g.name, kind: '소재', name: nm, description: a.description || '', templateId: a.templateId || '', bid: null, groupBudget: g.dailyBudget, url: track({ '캠페인명': camp, '그룹명': g.name, '소재명': m.kw ? g.name : nm, '키워드': '' }, g) });
      });
      if (!n) rows.push({ campaign: camp, group: g.name, kind: m.group, name: '', bid: g.bid, groupBudget: g.dailyBudget, url: track({ '캠페인명': camp, '그룹명': g.name, '소재명': g.name, '키워드': '' }, g) });
    });
    return rows;
  }

  /* ---------- 실행 단계 ---------- */
  var ref = function (key) { return { $ref: key }; };
  /**
   * plan → steps [{ key, label, media, op, account, conn, params }]
   * OFF 생성 규칙: 가지마다 '새로 만드는 가장 윗단계'만 OFF. 그 아래는 켜진 상태로 만들어 두어, 검수 후 윗단계 하나만 켜면 됨
   */
  function buildSteps(plan, rules) {
    var m = mediaOf(plan.media), steps = [];
    if (!m || !m.api) return steps;
    var rule = (rules || rulesWith())[plan.media], opt = { literalKeyword: !!plan.literalKeyword };
    function add(key, label, op, params) { steps.push({ key: key, label: label, media: m.api, op: op, account: String(plan.account || '').trim(), conn: plan.conn || '', params: params }); }

    if (plan.mode === 'change') {
      if (!m.change) return steps;
      (plan.changes || []).forEach(function (c, i) {
        var nm = (c.type === 'campaign' ? '캠페인' : m.group) + ' "' + c.name + '"';
        if (c.dailyBudget != null) add('b' + i, nm + ' 일예산 → ' + c.dailyBudget.toLocaleString('ko-KR') + '원', 'setBudget', { type: c.type, id: c.id, dailyBudget: c.dailyBudget });
        if (c.on === true || c.on === false) add('s' + i, nm + ' ' + (c.on ? 'ON' : 'OFF'), 'setStatus', { type: c.type, id: c.id, on: c.on });
      });
      return steps;
    }
    if (!m.create) return steps;

    var c = plan.campaign || {}, camp = campaignName(plan), off = plan.off !== false;
    var campNew = c.mode !== 'existing';
    var campId = campNew ? ref('camp') : c.id;
    if (campNew) {
      var cp = { name: c.name, dailyBudget: c.dailyBudget, off: off };
      if (plan.media === 'naver_powerlink') { cp.startDate = c.startDate || ''; cp.endDate = c.endDate || ''; }
      if (plan.media === 'kakao_keyword') { cp.channelId = c.channelId; cp.traceUrl = c.traceUrl; }
      if (plan.media === 'meta') { cp.objective = c.objective; cp.specialAdCategories = c.specialAdCategories || []; }
      add('camp', '캠페인 "' + c.name + '" 생성' + (off ? ' (OFF)' : ''), 'createCampaign', cp);
    }
    (plan.groups || []).forEach(function (g, gi) {
      var gNew = !g.existingId, gKey = 'g' + gi, gId = gNew ? ref(gKey) : g.existingId;
      var gOff = off && !campNew;                 // 새 캠페인이 OFF면 그룹은 켜 둠
      var leafOff = off && !campNew && !gNew;     // 기존 그룹에 추가하는 키워드·소재만 OFF
      if (plan.media === 'meta') {
        if (gNew) add(gKey, '광고세트 "' + g.name + '" 복제 생성' + (gOff ? ' (OFF)' : ''), 'copyAdset', { templateId: g.templateId || c.templateId, campaignId: campId, name: g.name, dailyBudget: g.dailyBudget, startDate: c.startDate || '', endDate: c.endDate || '', deepCopy: !g.ads.length && !!plan.deepCopy, off: gOff });
        g.ads.forEach(function (a, ai) {
          var aKey = gKey + 'a' + ai, nm = a.name || g.name;
          add(aKey, '광고 "' + nm + '" 복제 생성' + (leafOff ? ' (OFF)' : ''), 'copyAd', { templateId: a.templateId, adsetId: gId, name: a.name, off: leafOff });
          if (plan.applyUrlTags) add(aKey + 'u', '광고 "' + nm + '" URL 매개변수 지정', 'setUrlTags', { adId: ref(aKey), urlTags: buildParams(rule, { '캠페인명': camp, '그룹명': g.name, '소재명': nm, '키워드': '' }, opt) });
        });
        return;
      }
      if (gNew) {
        var gp = { campaignId: campId, name: g.name, bid: g.bid, dailyBudget: g.dailyBudget, off: gOff };
        if (plan.media === 'naver_powerlink') { gp.channelId = c.channelId; gp.mobileChannelId = c.mobileChannelId || c.channelId; }
        add(gKey, m.group + ' "' + g.name + '" 생성' + (gOff ? ' (OFF)' : ''), 'createAdgroup', gp);
      }
      // 추적 URL의 ID: 기존 캠페인·그룹은 입력한 ID, 새로 만드는 것은 자리 표시로 두고 ids 의 $ref 로 등록 때 채움. 소재 ID는 미확정이라 비움
      var ids = { '캠페인ID': campId, '그룹ID': gId };
      var idVars = function (v) { v['캠페인ID'] = campNew ? undefined : c.id; v['그룹ID'] = gNew ? undefined : g.existingId; v['소재ID'] = ''; return v; };
      var size = plan.media === 'kakao_keyword' && leafOff ? 20 : (m.batch || 100);   // 카카오는 키워드마다 OFF 요청을 따로 보내므로 OFF일 때 20개씩(60초 제한)
      for (var i = 0; i < g.keywords.length; i += size) {
        var part = g.keywords.slice(i, i + size);
        add(gKey + 'k' + i, '"' + g.name + '" 키워드 ' + (i + 1) + '~' + (i + part.length) + ' 등록' + (leafOff ? ' (OFF)' : ''), 'createKeywords', {
          adgroupId: gId, off: leafOff, ids: ids,
          items: part.map(function (k) { return { keyword: k.keyword, bid: k.bid, url: joinUrl(plan.landingUrl, buildParams(rule, idVars({ '캠페인명': camp, '그룹명': g.name, '소재명': k.keyword, '키워드': k.keyword }), opt)) }; }),
        });
      }
      if (plan.media === 'naver_powerlink') g.ads.forEach(function (a, ai) {
        add(gKey + 'a' + ai, '"' + g.name + '" 소재 "' + a.headline + '" 등록' + (leafOff ? ' (OFF)' : ''), 'createAd', { adgroupId: gId, headline: a.headline, description: a.description, off: leafOff, ids: ids, url: joinUrl(plan.landingUrl, buildParams(rule, idVars({ '캠페인명': camp, '그룹명': g.name, '소재명': g.name, '키워드': '' }), { literalKeyword: false })) });
      });
    });
    return steps;
  }
  /** 앞 단계 결과로 $ref 채우기. 아직 없는 값이 있으면 null */
  function resolveParams(params, results) {
    var missing = false;
    function walk(v) {
      if (Array.isArray(v)) return v.map(walk);
      if (v && typeof v === 'object') {
        if (v.$ref) { var r = results[v.$ref]; if (!r || !r.id) { missing = true; return null; } return r.id; }
        var o = {}; Object.keys(v).forEach(function (k) { o[k] = walk(v[k]); }); return o;
      }
      return v;
    }
    var out = walk(params);
    if (missing) return null;
    if (out && out.ids) {   // 추적 URL 안의 ID 자리 표시를 실제 ID로
      var ids = out.ids; delete out.ids;
      var put = function (v) { if (typeof v === 'string') return putIds(v, ids); if (Array.isArray(v)) return v.map(put); if (v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function (k) { o[k] = put(v[k]); }); return o; } return v; };
      out = put(out);
    }
    return out;
  }

  /* ---------- 내보내기 ---------- */
  var won = function (n) { return n == null || n !== n ? '' : n; };
  /** 세팅 시트(엑셀) — 시트별 2차원 배열 */
  function exportSheets(plan, rules) {
    var m = mediaOf(plan.media), c = plan.campaign || {}, rows = buildRows(plan, rules), rule = (rules || rulesWith())[plan.media];
    var summary = [
      ['항목', '값'], ['브랜드', plan.brand || ''], ['담당자', plan.owner || ''], ['매체', m.label], ['광고계정 ID', plan.account || ''],
      ['캠페인', campaignName(plan) + (c.mode === 'existing' ? ' (기존)' : ' (신규)')], ['캠페인 일예산', won(c.dailyBudget)], ['시작일', c.startDate || ''], ['종료일', c.endDate || ''],
      ['랜딩 URL', plan.landingUrl || ''], ['추적값 넣는 위치', m.placeLabel], ['생성 상태', plan.off !== false ? 'OFF로 생성 후 검수' : 'ON으로 생성'],
      [m.group + ' 수', (plan.groups || []).length], ['키워드 수', rows.filter(function (r) { return r.kind === '키워드'; }).length], ['소재 수', rows.filter(function (r) { return r.kind === '소재'; }).length], ['메모', plan.memo || ''],
    ];
    var struct = [['캠페인', m.group, '구분', m.kw ? '키워드 / 소재 제목' : '소재명', '설명', '입찰가', m.group + ' 일예산', m.place === 'params' ? '매개변수(' + m.placeLabel + ')' : '연결 URL(' + m.placeLabel + ')']];
    rows.forEach(function (r) { struct.push([r.campaign, r.group, r.kind, r.name, r.description || '', won(r.bid), won(r.groupBudget), r.url]); });
    var groups = [[m.group, '일예산', '기본 입찰가', '키워드 수', '소재 수', '템플릿 ID', '기존 ID']];
    (plan.groups || []).forEach(function (g) { groups.push([g.name, won(g.dailyBudget), won(g.bid), g.keywords.length, g.ads.length, g.templateId || '', g.existingId || '']); });
    var ruleSheet = [['파라미터', '값(규칙)'], ['utm_source', rule.source], ['utm_medium', rule.medium], ['utm_campaign', rule.campaign], ['utm_content', rule.content], ['utm_term', rule.term || '(없음)']];
    return [{ name: '요약', rows: summary }, { name: '구조', rows: struct }, { name: m.group, rows: groups }, { name: '추적URL규칙', rows: ruleSheet }];
  }
  function csv(rows) {
    return rows.map(function (r) { return r.map(function (v) { var s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(','); }).join('\r\n');
  }
  /** 구글 애즈 에디터 가져오기용 CSV (검색 캠페인 · 키워드). 일치 유형은 화면에서 고른 값 */
  function googleEditorRows(plan, rules) {
    var c = plan.campaign || {}, camp = campaignName(plan), rule = (rules || rulesWith()).google_ads;
    var st = plan.off !== false ? 'Paused' : 'Enabled';
    var suffix = buildParams(rule, { '캠페인명': camp, '그룹명': '', '소재명': '', '키워드': '' }, {});
    var out = [['Campaign', 'Campaign Type', 'Campaign Status', 'Budget', 'Final URL suffix', 'Ad Group', 'Ad Group Status', 'Max CPC', 'Keyword', 'Criterion Type', 'Final URL', 'Status']];
    if (c.mode !== 'existing') out.push([camp, 'Search', st, won(c.dailyBudget), suffix, '', '', '', '', '', '', '']);
    (plan.groups || []).forEach(function (g) {
      if (!g.existingId) out.push([camp, '', '', '', '', g.name, 'Enabled', won(g.bid), '', '', '', '']);
      g.keywords.forEach(function (k) { out.push([camp, '', '', '', '', g.name, '', won(k.bid), k.keyword, plan.matchType || 'Exact', plan.landingUrl || '', 'Enabled']); });
    });
    return out;
  }

  return { BRANDS: BRANDS, MEDIA: MEDIA, mediaOf: mediaOf, DEFAULT_RULES: DEFAULT_RULES, rulesWith: rulesWith, encVal: encVal, buildParams: buildParams, joinUrl: joinUrl,
    parseTable: parseTable, toNum: toNum, parseGroups: parseGroups, validate: validate, buildRows: buildRows, buildSteps: buildSteps, resolveParams: resolveParams,
    exportSheets: exportSheets, putIds: putIds, showIds: showIds, hasIdMark: hasIdMark, csv: csv, googleEditorRows: googleEditorRows, campaignName: campaignName };
});
