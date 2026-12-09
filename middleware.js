// Vercel 라우팅 미들웨어 — 화면(정적 파일)까지 접속 IP 제한. API는 api/_util.js 에서도 한 번 더 확인
// 허용 IP: 환경 변수 ALLOWED_IPS (쉼표로 여러 개, '*' = 제한 없음), 비어 있으면 아래 기본값
const DEFAULT_ALLOWED = '112.223.9.20';

export const config = { matcher: ['/((?!api/cron).*)'] };

export default function middleware(request) {
  const list = String(process.env.ALLOWED_IPS || DEFAULT_ALLOWED).split(',').map((x) => x.trim()).filter(Boolean);
  if (list.includes('*')) return;
  const ip = (request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0] || '').trim().replace(/^::ffff:/, '');
  if (list.includes(ip)) return;
  return new Response(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>접속 제한</title></head>
<body style="font-family:system-ui,'Malgun Gothic',sans-serif;max-width:560px;margin:80px auto;padding:0 16px;color:#15191e;line-height:1.6">
<h1 style="font-size:20px">허용되지 않은 접속 위치입니다</h1><p>이 사이트는 사무실 네트워크에서만 사용할 수 있습니다.</p>
<p style="color:#666">현재 IP: ${ip.replace(/[^0-9a-fA-F:.]/g, '')}</p></body></html>`, { status: 403, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
