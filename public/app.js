/* KS 광고 세팅 자동화 — 화면 동작
 * 세팅안 입력 → 미리보기(KSCore) → /api/run 을 단계별로 호출 (매체에 보내는 일은 서버만 함) */
(function () {
  'use strict';
  const C = window.KSCore;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n == null || n !== n ? '' : Number(n).toLocaleString('ko-KR'));
  const LS = { get(k, d) { try { const v = localStorage.getItem('adsetup.' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem('adsetup.' + k, JSON.stringify(v)); } catch (_) { /* 저장 불가 환경은 무시 */ } } };

  const state = { status: null, rules: C.rulesWith(LS.get('rules', null)), plan: null, steps: [], results: {}, stepState: {}, calls: [], running: false, tree: [], runId: '' };

  let toastT;
  function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200); }

  async function api(path, opt) {
    const r = await fetch(path, Object.assign({ credentials: 'same-origin', headers: { 'content-type': 'application/json' } }, opt));
    let j = {}; try { j = await r.json(); } catch (_) { /* 본문 없음 */ }
    if (r.status === 401 && !path.startsWith('/api/login')) { showLogin(); throw new Error(j.error || '로그인이 필요합니다.'); }
    if (!r.ok) throw new Error(j.error || `요청 실패 (${r.status})`);
    return j;
  }

  /* ---------- 로그인 ---------- */
  function showLogin() { $('#app').hidden = true; $('#login').hidden = false; $('#lgName').value = LS.get('name', ''); setTimeout(() => ($('#lgName').value ? $('#lgPw') : $('#lgName')).focus(), 0); }
  async function doLogin() {
    $('#lgMsg').hidden = true;
    try { const j = await api('/api/login', { method: 'POST', body: JSON.stringify({ name: $('#lgName').value, password: $('#lgPw').value }) }); LS.set('name', j.name); await start(); }
    catch (e) { $('#lgMsg').textContent = e.message; $('#lgMsg').hidden = false; }
  }
  async function start() {
    $('#login').hidden = true; $('#app').hidden = false;
    state.status = await api('/api/status');
    $('#who').textContent = state.status.name ? state.status.name + ' 님' : '';
    renderStatus(); syncMedia();
  }

  /* ---------- 연결 상태 ---------- */
  const mediaDef = () => C.mediaOf($('#media').value);
  const apiInfo = (m) => (state.status.media || []).find((x) => x.id === (m && m.api));
  function renderStatus() {
    const s = state.status;
    const b = $('#modeBadge');
    if (s.live && s.canRun) { b.className = 'badge ok'; b.textContent = '실제 등록 켜짐'; }
    else if (s.live) { b.className = 'badge warn'; b.textContent = '미리보기·내보내기만 (실행 권한 없음)'; }
    else if (s.locked) { b.className = 'badge warn'; b.textContent = '미리보기 전용 (로그인 꺼짐)'; }
    else { b.className = 'badge warn'; b.textContent = '미리보기 전용 (SETUP_LIVE 꺼짐)'; }
    $('#conn').innerHTML = C.MEDIA.map((m) => {
      const a = apiInfo(m);
      if (!m.api) return `<span class="badge no">${esc(m.label)} · 파일 내보내기</span>`;
      const what = m.create ? '생성·변경' : 'ON/OFF·예산';
      return a && a.ready ? `<span class="badge ok">${esc(m.label)} · API ${what}</span>` : `<span class="badge bad">${esc(m.label)} · API 키 없음</span>`;
    }).join('');
    $('#connHint').textContent = (s.log ? '실행 기록: Supabase 저장' : '실행 기록: 저장 안 함(SUPABASE 미설정)') + ' · ' + (s.notify ? 'Mattermost 알림 켜짐' : 'Mattermost 알림 꺼짐') + (s.maxDailyBudget ? ' · 일예산 상한 ' + fmt(s.maxDailyBudget) + '원' : '');
  }

  /* ---------- 입력 화면을 매체·작업에 맞춤 ---------- */
  const mode = () => document.querySelector('input[name=mode]:checked').value;
  const cmode = () => document.querySelector('input[name=cmode]:checked').value;
  function syncMedia() {
    const m = mediaDef(), id = m.id, change = mode() === 'change', isNew = cmode() === 'new';
    $('#secCreate').hidden = change; $('#secChange').hidden = !change;
    $('#landingWrap').hidden = change || m.place !== 'url';
    const canLookup = !!m.api;
    $('#loadCamp').hidden = isNew || !canLookup;
    $('#cNameWrap').hidden = !isNew && canLookup; $('#cPickWrap').hidden = isNew || !canLookup;
    $('#cNameWrap').firstChild.textContent = isNew ? '캠페인 이름' : '기존 캠페인 이름';
    $('#cBudgetWrap').hidden = !isNew;
    $('#cStartWrap').hidden = $('#cEndWrap').hidden = !(isNew && id !== 'kakao_keyword') && id !== 'meta';
    $('#chWrap').hidden = !(id === 'naver_powerlink' || (id === 'kakao_keyword' && isNew));
    $('#objWrap').hidden = $('#sacWrap').hidden = !(id === 'meta' && isNew);
    $('#tplWrap').hidden = $('#deepWrap').hidden = $('#tagWrap').hidden = id !== 'meta';
    $('#traceWrap').hidden = !(id === 'kakao_keyword' && isNew);
    $('#matchWrap').hidden = $('#dlGoogle').hidden = id !== 'google_ads';
    $('#litWrap').hidden = !/\{keyword\}/.test(state.rules[id].term || '') || m.place !== 'url';
    $('#kWrap').hidden = !m.kw;
    $('#gTitle').textContent = m.group + ' 설정';
    $('#gHint').innerHTML = id === 'meta'
      ? '한 줄에 광고세트 하나: <b>광고세트명 · 일예산 · (비움) · 템플릿 광고세트 ID · 기존 광고세트 ID</b>. 기존 광고세트에 광고만 추가하려면 5번째 칸에 ID를 넣으세요.'
      : `한 줄에 ${esc(m.group)} 하나: <b>그룹명 · 일예산 · 기본 입찰가 · (비움) · 기존 그룹 ID</b>. 기존 그룹에 키워드만 추가하려면 5번째 칸에 ID를 넣으세요. 키워드 표에만 있는 그룹은 설정 없이 새로 만듭니다.`;
    $('#aWrap').hidden = !(id === 'naver_powerlink' || !m.kw);
    $('#aTitle').textContent = id === 'meta' ? '광고 (템플릿 광고 복제)' : '소재';
    $('#aHint').innerHTML = id === 'naver_powerlink' ? '<b>그룹명 · 제목 · 설명</b> (파워링크 텍스트 소재). 비우면 소재는 만들지 않습니다.'
      : id === 'meta' ? '<b>광고세트명 · 광고명 · 템플릿 광고 ID</b>. 템플릿 광고를 해당 광고세트로 복제하고 이름을 바꿉니다.'
        : '<b>그룹명 · 소재명</b>. 소재마다 넣을 추적 URL을 만들어 세팅 시트로 내보냅니다.';
    $('#pv').hidden = true; $('#pvMsgs').innerHTML = ''; $('#secResult').hidden = true;
    LS.set('last', { brand: $('#brand').value, media: id, account: $('#account').value });
  }

  /* ---------- 매체 조회 ---------- */
  async function lookup(what, extra) {
    const m = mediaDef();
    const q = new URLSearchParams(Object.assign({ media: m.api, what, account: $('#account').value.trim(), conn: $('#connNo').value.trim() }, extra));
    return (await api('/api/lookup?' + q)).items || [];
  }
  async function withBusy(btn, fn) { const t = btn.textContent; btn.disabled = true; btn.textContent = '불러오는 중…'; try { await fn(); } catch (e) { toast(e.message); } finally { btn.disabled = false; btn.textContent = t; } }
  function fillSelect(sel, items, empty) {
    sel.innerHTML = `<option value="">${esc(items.length ? '선택' : empty)}</option>` + items.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}${x.on === false ? ' (OFF)' : ''}</option>`).join('');
    if (items.length === 1) sel.value = items[0].id;
  }

  /* ---------- ON/OFF·예산 표 ---------- */
  function renderTree() {
    const m = mediaDef();
    $('#treeWrap').hidden = !state.tree.length;
    $('#tree').innerHTML = state.tree.map((r, i) => `<tr class="${r.type === 'campaign' ? '' : 'sub'}">
      <td>${r.type === 'campaign' ? '캠페인' : esc(m.group)}</td><td>${esc(r.name)}</td>
      <td><span class="badge ${r.on ? 'ok' : 'no'}">${r.on ? 'ON' : 'OFF'}</span></td><td class="num">${r.dailyBudget == null ? '—' : fmt(r.dailyBudget)}</td>
      <td><select data-i="${i}" data-k="on" aria-label="${esc(r.name)} 바꿀 상태"><option value="">유지</option><option value="1">ON</option><option value="0">OFF</option></select></td>
      <td><input type="text" inputmode="numeric" data-i="${i}" data-k="budget" aria-label="${esc(r.name)} 바꿀 일예산" placeholder="유지"></td>
      <td>${r.type === 'campaign' && !r.loaded ? `<button data-load="${i}">${esc(m.group)} 보기</button>` : ''}</td></tr>`).join('');
    state.tree.forEach((r, i) => {
      if (r.newOn != null) document.querySelector(`[data-i="${i}"][data-k="on"]`).value = r.newOn ? '1' : '0';
      if (r.newBudget) document.querySelector(`[data-i="${i}"][data-k="budget"]`).value = r.newBudget;
    });
  }
  function readTreeInputs() {
    document.querySelectorAll('#tree [data-i]').forEach((el) => {
      const r = state.tree[Number(el.dataset.i)];
      if (el.dataset.k === 'on') r.newOn = el.value === '' ? null : el.value === '1'; else r.newBudget = el.value.trim();
    });
  }

  /* ---------- 세팅안 읽기 ---------- */
  function readPlan() {
    const m = mediaDef(), isNew = cmode() === 'new';
    const plan = { mode: mode(), brand: $('#brand').value, owner: state.status.name || '', memo: $('#memo').value.trim(), media: m.id, account: $('#account').value.trim().replace(/-/g, ''), conn: $('#connNo').value.trim(),
      landingUrl: $('#landing').value.trim(), off: $('#off').checked, literalKeyword: !$('#litWrap').hidden && $('#literal').checked, deepCopy: $('#deep').checked, applyUrlTags: $('#tags').checked, matchType: $('#match').value };
    if (plan.mode === 'change') {
      readTreeInputs();
      plan.changes = state.tree.filter((r) => r.newOn != null || r.newBudget).map((r) => ({ type: r.type, id: r.id, name: r.name, on: r.newOn == null || r.newOn === r.on ? null : r.newOn, dailyBudget: r.newBudget ? C.toNum(r.newBudget) : null }))
        .filter((c) => c.on != null || c.dailyBudget != null);
      return { plan, parseErrors: [] };
    }
    const pick = $('#cPick');
    const useList = !isNew && !!m.api;
    plan.campaign = { mode: isNew ? 'new' : 'existing', name: isNew || !useList ? $('#cName').value.trim() : '', id: useList ? pick.value : (isNew ? '' : $('#cName').value.trim()),
      existingName: useList && pick.selectedIndex > 0 ? pick.options[pick.selectedIndex].textContent.replace(/ \(OFF\)$/, '') : '',
      dailyBudget: isNew ? C.toNum($('#cBudget').value) : null, startDate: $('#cStartWrap').hidden ? '' : $('#cStart').value, endDate: $('#cEndWrap').hidden ? '' : $('#cEnd').value,
      channelId: $('#channel').value, objective: $('#objective').value, specialAdCategories: $('#sac').value ? [$('#sac').value] : [], templateId: $('#tpl').value.replace(/\s/g, ''),
      traceUrl: $('#trace').value === '' ? '' : $('#trace').value === 'on' };
    const g = C.parseGroups(m.id, $('#kText').value, $('#gText').value, $('#aWrap').hidden ? '' : $('#aText').value);
    plan.groups = g.groups;
    return { plan, parseErrors: g.errors };
  }

  /* ---------- 미리보기 ---------- */
  const list = (cls, items) => (items.length ? `<div class="msg ${cls}"><ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '');
  function preview() {
    const { plan, parseErrors } = readPlan();
    const v = C.validate(plan, state.rules);
    const errors = parseErrors.concat(v.errors);
    $('#pvMsgs').innerHTML = list('bad', errors) + list('warn', v.warns);
    $('#secResult').hidden = true;
    if (errors.length) { $('#pv').hidden = true; return; }
    const m = mediaDef(), a = apiInfo(m);
    state.plan = plan; state.steps = C.buildSteps(plan, state.rules); state.results = {}; state.stepState = {}; state.calls = [];
    const rows = plan.mode === 'create' ? C.buildRows(plan, state.rules) : [];
    const kw = rows.filter((r) => r.kind === '키워드').length, ads = rows.filter((r) => r.kind === '소재').length;
    $('#pvTiles').innerHTML = (plan.mode === 'create'
      ? [['캠페인', plan.campaign.mode === 'new' ? '신규 1' : '기존'], [m.group, (plan.groups || []).length], ['키워드', kw], ['소재', ads], ['API 단계', state.steps.length]]
      : [['대상', plan.changes.length], ['API 단계', state.steps.length]]).map((t) => `<div class="tile"><div class="l">${esc(t[0])}</div><div class="v">${esc(typeof t[1] === 'number' ? fmt(t[1]) : t[1])}</div></div>`).join('');
    const sample = rows.slice(0, 3);
    $('#pvUrls').innerHTML = sample.length ? `<p class="hint" style="margin:0 0 6px">넣는 위치: ${esc(m.placeLabel)}</p><div class="tw"><table><thead><tr><th>${esc(m.group)}</th><th>${m.kw ? '키워드·소재' : '소재'}</th><th>${m.place === 'params' ? '매개변수' : '연결 URL'}</th></tr></thead><tbody>${sample.map((r) => `<tr><td>${esc(r.group)}</td><td>${esc(r.name || '—')}</td><td class="mono">${esc(r.url)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">상태·예산 변경에는 추적 URL이 없습니다.</p>';
    renderSteps();
    const hasSteps = state.steps.length > 0;
    $('#runLive').hidden = $('#runDry').hidden = !hasSteps; $('#retry').hidden = true;
    $('#runLive').disabled = !(state.status.live && state.status.canRun && a && a.ready);
    $('#dlXlsx').hidden = $('#dlCsv').hidden = plan.mode !== 'create';
    $('#runHint').textContent = !hasSteps ? '이 매체는 파일로 내보내 매체 화면에서 등록합니다.'
      : !(a && a.ready) ? `${m.label} API 키가 없어 실행할 수 없습니다. '보낼 요청 확인'과 파일 내보내기는 됩니다.`
        : state.status.locked ? "로그인이 꺼져 있어 실제 등록을 막았습니다(로그인을 켜면 실행 가능). '보낼 요청 확인'으로 요청 내용을 먼저 검토하세요."
        : !state.status.live ? "실제 등록이 꺼져 있습니다(SETUP_LIVE). '보낼 요청 확인'으로 요청 내용을 먼저 검토하세요."
          : !state.status.canRun ? '실행 권한이 없는 계정입니다. 요청 확인과 파일 내보내기만 됩니다.' : '';
    $('#pv').hidden = false;
  }
  const ST = { ok: ['ok', '완료'], fail: ['fail', '실패'], skip: ['skip', '건너뜀'], run: ['run', '실행 중…'], dry: ['ok', '요청 확인'] };
  function renderSteps() {
    $('#pvSteps').innerHTML = state.steps.length ? state.steps.map((s, i) => {
      const st = state.stepState[s.key];
      return `<tr><td class="num">${i + 1}</td><td>${esc(s.label)}</td><td>${st ? `<span class="st ${ST[st.s][0]}">${ST[st.s][1]}</span>${st.note ? ` <span class="small muted">${esc(st.note)}</span>` : ''}` : ''}</td></tr>`;
    }).join('') : '<tr><td colspan="3" class="muted">API 단계 없음 — 파일로 내보냅니다.</td></tr>';
  }

  /* ---------- 실행 ---------- */
  function noteOf(r) {
    if (!r) return '';
    const p = [];
    if (r.id && !/미리보기/.test(r.id)) p.push('ID ' + r.id);
    if (r.count != null) p.push(r.count + '개 등록');
    if (r.rejected && r.rejected.length) p.push('제외 ' + r.rejected.length + '개: ' + r.rejected.slice(0, 3).map((x) => x.keyword + (x.reason ? '(' + x.reason + ')' : '')).join(', ') + (r.rejected.length > 3 ? ' …' : ''));
    return p.join(' · ');
  }
  async function run(dry, onlyPending) {
    if (state.running) return;
    state.running = true; state.runId = state.runId && onlyPending ? state.runId : new Date().toISOString().replace(/\D/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);
    if (!onlyPending) { state.results = {}; state.stepState = {}; state.calls = []; }
    ['#runLive', '#runDry', '#retry', '#preview'].forEach((s) => { $(s).disabled = true; });
    $('#secResult').hidden = false; $('#resMsg').innerHTML = '';
    let ok = 0, fail = 0, skip = 0;
    for (let i = 0; i < state.steps.length; i++) {
      const s = state.steps[i], prev = state.stepState[s.key];
      $('#prog').style.width = Math.round((i / state.steps.length) * 100) + '%';
      if (onlyPending && prev && prev.s === 'ok') { ok++; continue; }
      const params = C.resolveParams(s.params, state.results);
      if (!params) { state.stepState[s.key] = { s: 'skip', note: '앞 단계가 끝나지 않아 건너뜀' }; skip++; renderSteps(); continue; }
      state.stepState[s.key] = { s: 'run' }; renderSteps();
      try {
        const j = await api('/api/run', { method: 'POST', body: JSON.stringify({ runId: state.runId, no: i + 1, label: s.label, dry, step: { media: s.media, op: s.op, account: s.account, conn: s.conn, params } }) });
        state.results[s.key] = j.result || {};
        (j.calls || []).forEach((c) => state.calls.push(Object.assign({ step: i + 1 }, c)));
        state.stepState[s.key] = { s: dry ? 'dry' : 'ok', note: noteOf(j.result) }; ok++;
      } catch (e) { state.stepState[s.key] = { s: 'fail', note: e.message }; fail++; if (/로그인/.test(e.message)) break; }
      renderSteps();
    }
    $('#prog').style.width = '100%';
    $('#calls').textContent = state.calls.map((c) => `#${c.step} ${c.label}\n${c.method} ${c.url}${c.body !== undefined ? '\n' + JSON.stringify(c.body, null, 1) : ''}`).join('\n\n');
    const head = dry ? `요청 ${state.calls.length}건을 확인했습니다. 매체에는 보내지 않았습니다.` : `완료 ${ok} · 실패 ${fail} · 건너뜀 ${skip} (전체 ${state.steps.length}단계)`;
    $('#resMsg').innerHTML = `<div class="msg ${fail ? 'bad' : dry ? 'info' : 'good'}">${esc(head)}${!dry && fail ? ' — 실패 사유를 확인한 뒤 \'실패·미실행 단계만 다시\'를 누르세요. 응답 시간 초과는 매체 화면에서 등록 여부를 먼저 확인하세요.' : ''}${!dry && !fail && state.plan.off && state.plan.mode === 'create' ? ' — OFF로 만들었습니다. 매체 화면에서 검수한 뒤 켜세요.' : ''}</div>`;
    if (!dry) {
      const m = mediaDef();
      try { await api('/api/run', { method: 'POST', body: JSON.stringify({ finish: { media: m.label, brand: state.plan.brand, ok, fail, total: state.steps.length, summary: state.plan.mode === 'create' ? `캠페인 "${C.campaignName(state.plan)}" · ${m.group} ${(state.plan.groups || []).length}개` : `상태·예산 변경 ${state.plan.changes.length}건` } }) }); } catch (_) { /* 알림 실패는 무시 */ }
    }
    state.running = false;
    ['#runDry', '#preview'].forEach((s) => { $(s).disabled = false; });
    const a = apiInfo(mediaDef());
    $('#runLive').disabled = !(state.status.live && state.status.canRun && a && a.ready);
    $('#retry').hidden = dry || !(fail || skip); $('#retry').disabled = false;
    $('#secResult').scrollIntoView({ block: 'nearest' });
  }
  function askLive() {
    const m = mediaDef(), p = state.plan;
    $('#cfBody').innerHTML = `<p><b>${esc(m.label)}</b> 광고계정 <b>${esc(p.account)}</b> · 브랜드 <b>${esc(p.brand)}</b></p><p>${p.mode === 'create' ? `캠페인 "${esc(C.campaignName(p))}" (${p.campaign.mode === 'new' ? '신규' : '기존'}) · ${esc(m.group)} ${(p.groups || []).length}개 · 키워드 ${fmt((p.groups || []).reduce((n, g) => n + g.keywords.length, 0))}개` : `상태·예산 변경 ${p.changes.length}건`} — <b>${state.steps.length}단계</b></p><p>${p.mode === 'create' ? (p.off ? '새로 만드는 윗단계는 <b>OFF</b>로 생성합니다.' : '<b style="color:var(--bad)">ON으로 생성 — 검수가 끝나면 바로 노출·과금됩니다.</b>') : '<b>변경 즉시 반영됩니다.</b>'}</p>`;
    $('#cfOk').checked = false; $('#cfYes').disabled = true; $('#confirm').showModal();
  }

  /* ---------- 내려받기 ---------- */
  const stamp = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
  const fname = (kind, ext) => `광고세팅_${state.plan.brand}_${mediaDef().label.replace(/\s/g, '')}_${kind}_${stamp()}.${ext}`;
  function saveBlob(name, text) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function dlXlsx() {
    const wb = XLSX.utils.book_new();
    C.exportSheets(state.plan, state.rules).forEach((s) => { const ws = XLSX.utils.aoa_to_sheet(s.rows); ws['!cols'] = s.rows[0].map((_, i) => ({ wch: i === s.rows[0].length - 1 ? 80 : 20 })); XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31)); });
    XLSX.writeFile(wb, fname('세팅시트', 'xlsx'));
  }
  function dlResult() {
    const rows = [['#', '작업', '상태', '결과']].concat(state.steps.map((s, i) => { const st = state.stepState[s.key] || {}; return [i + 1, s.label, st.s ? ST[st.s][1] : '미실행', st.note || '']; }));
    Object.keys(state.results).forEach((k) => (state.results[k].ids || []).forEach((x) => rows.push(['', '키워드 ID', x.keyword, x.id])));
    saveBlob(fname('실행결과', 'csv'), C.csv(rows));
  }

  /* ---------- 추적 URL 규칙 ---------- */
  function renderRules() {
    $('#rules').innerHTML = C.MEDIA.map((m) => { const r = state.rules[m.id]; return `<tr><td>${esc(m.label)}</td>${['source', 'medium', 'campaign', 'content', 'term'].map((k) => `<td><input type="text" data-m="${m.id}" data-k="${k}" value="${esc(r[k] || '')}" aria-label="${esc(m.label)} ${k}" style="width:150px"></td>`).join('')}</tr>`; }).join('');
  }

  /* ---------- 시작 ---------- */
  function init() {
    const last = LS.get('last', {});
    $('#brand').innerHTML = '<option value="">선택</option>' + C.BRANDS.map((b) => `<option>${esc(b)}</option>`).join('');
    $('#media').innerHTML = C.MEDIA.map((m) => `<option value="${m.id}">${esc(m.label)}</option>`).join('');
    if (last.brand) $('#brand').value = last.brand; if (last.media && C.mediaOf(last.media)) $('#media').value = last.media; if (last.account) $('#account').value = last.account;
    renderRules();
    $('#lgBtn').onclick = doLogin; $('#lgPw').onkeydown = (e) => { if (e.key === 'Enter') doLogin(); };
    $('#logout').onclick = async () => { try { await api('/api/login', { method: 'DELETE' }); } catch (_) { /* 무시 */ } location.reload(); };
    document.querySelectorAll('input[name=mode],input[name=cmode]').forEach((el) => { el.onchange = syncMedia; });
    $('#media').onchange = () => { state.tree = []; renderTree(); $('#channel').innerHTML = $('#cPick').innerHTML = '<option value="">불러오기를 누르세요</option>'; syncMedia(); };
    $('#brand').onchange = syncMedia; $('#account').onchange = syncMedia;
    $('#loadCh').onclick = (e) => { e.preventDefault(); withBusy($('#loadCh'), async () => fillSelect($('#channel'), await lookup('channels'), '비즈채널 없음')); };
    $('#loadCamp').onclick = () => withBusy($('#loadCamp'), async () => fillSelect($('#cPick'), await lookup('campaigns'), '캠페인 없음'));
    $('#loadTree').onclick = () => withBusy($('#loadTree'), async () => {
      const m = mediaDef(); if (!m.change) { toast(m.label + '은(는) API 변경을 지원하지 않습니다.'); return; }
      state.tree = (await lookup('campaigns')).map((c) => Object.assign({}, c, { type: 'campaign' })); $('#treeInfo').textContent = `캠페인 ${state.tree.length}개`; renderTree();
    });
    $('#tree').onclick = (e) => {
      const b = e.target.closest('[data-load]'); if (!b) return;
      const i = Number(b.dataset.load), c = state.tree[i];
      withBusy(b, async () => { readTreeInputs(); const gs = await lookup('adgroups', { campaignId: c.id }); c.loaded = true; state.tree.splice(i + 1, 0, ...gs.map((g) => Object.assign({}, g, { type: 'adgroup' }))); renderTree(); });
    };
    $('#preview').onclick = () => { try { preview(); } catch (e) { toast(e.message); } };
    $('#runDry').onclick = () => run(true, false);
    $('#runLive').onclick = askLive;
    $('#retry').onclick = () => run(false, true);
    $('#cfOk').onchange = () => { $('#cfYes').disabled = !$('#cfOk').checked; };
    $('#cfNo').onclick = () => $('#confirm').close();
    $('#cfYes').onclick = () => { $('#confirm').close(); run(false, false); };
    $('#dlXlsx').onclick = dlXlsx;
    $('#dlCsv').onclick = () => { const sh = C.exportSheets(state.plan, state.rules)[1]; saveBlob(fname('구조', 'csv'), C.csv(sh.rows)); };
    $('#dlGoogle').onclick = () => saveBlob(fname('구글애즈에디터', 'csv'), C.csv(C.googleEditorRows(state.plan, state.rules)));
    $('#dlResult').onclick = dlResult;
    $('#ruleSave').onclick = () => { const over = {}; document.querySelectorAll('#rules input').forEach((el) => { (over[el.dataset.m] = over[el.dataset.m] || {})[el.dataset.k] = el.value.trim(); }); LS.set('rules', over); state.rules = C.rulesWith(over); syncMedia(); toast('규칙을 저장했습니다.'); };
    $('#ruleReset').onclick = () => { LS.set('rules', null); state.rules = C.rulesWith(null); renderRules(); syncMedia(); toast('기본값으로 되돌렸습니다.'); };
    api('/api/login').then((j) => (j.ok ? start() : showLogin())).catch(() => showLogin());
  }
  init();
})();
