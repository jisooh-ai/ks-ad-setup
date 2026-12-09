// 실행 기록 — 마케팅 OS Supabase 의 as_setup_log 테이블(선택) + Mattermost 알림(선택)
// 필요(선택): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY · MATTERMOST_WEBHOOK_URL
const { http } = require('./http');
const envv = (k) => String(process.env[k] || '').trim();
const logOn = () => !!(envv('SUPABASE_URL') && envv('SUPABASE_SERVICE_ROLE_KEY'));

/** 기록 실패는 실행을 막지 않음. 저장 여부를 돌려줌 */
async function save(row) {
  if (!logOn()) return false;
  try {
    const key = envv('SUPABASE_SERVICE_ROLE_KEY');
    const r = await http(envv('SUPABASE_URL').replace(/\/$/, '') + '/rest/v1/as_setup_log', {
      method: 'POST', headers: { apikey: key, authorization: 'Bearer ' + key, 'content-type': 'application/json', prefer: 'return=minimal' },
      body: JSON.stringify(row),
    }, 8000);
    if (!r.ok) console.error('as_setup_log 저장 실패', r.status, r.text.slice(0, 200));
    return r.ok;
  } catch (e) { console.error('as_setup_log 저장 실패', e.message); return false; }
}

async function notify(text) {
  const url = envv('MATTERMOST_WEBHOOK_URL'); if (!url) return false;
  try { const r = await http(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) }, 8000); return r.ok; } catch (e) { console.error('Mattermost 알림 실패', e.message); return false; }
}

module.exports = { save, notify, logOn };
