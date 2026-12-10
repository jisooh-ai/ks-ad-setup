// 로컬 확인용 서버 — public/ 정적 파일 + api/*.js 함수 (Vercel 없이 실행)
//   node test/dev-server.js [포트]      → http://localhost:3000
// ALLOWED_IPS 가 없으면 로컬에서는 '*' 로 둠. TEAM_PASSWORD 가 없으면 로그인 없이 열림.
const http = require('http');
const fs = require('fs');
const path = require('path');
// 저장소 루트의 .env 를 읽음(이미 있는 환경 변수가 우선). .env 는 .gitignore 에 있어 올라가지 않음
(function loadEnv() {
  const f = path.join(__dirname, '..', '.env'); if (!fs.existsSync(f)) return;
  fs.readFileSync(f, 'utf8').split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (!m || process.env[m[1]] !== undefined) return;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  });
})();
if (!process.env.ALLOWED_IPS) process.env.ALLOWED_IPS = '*';
process.env.SETUP_LOCAL = '1';   // 로컬 실행 표시 — 로그인 없이도 실계정 검증 가능(이 PC에서만)
const PUB = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.css': 'text/css' };

function start(port) {
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname.startsWith('/api/')) {
      const name = u.pathname.slice(5).replace(/[^a-z-]/g, '');
      const file = path.join(__dirname, '..', 'api', name + '.js');
      if (!fs.existsSync(file)) { res.statusCode = 404; return res.end('{}'); }
      let raw = ''; for await (const c of req) raw += c;
      try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }
      res.status = (c) => { res.statusCode = c; return res; };
      res.json = (o) => { res.setHeader('content-type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); };
      return require(file)(req, res);
    }
    const f = path.join(PUB, u.pathname === '/' ? 'index.html' : path.normalize(u.pathname).replace(/^(\.\.[/\\])+/, ''));
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream');
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((r) => srv.listen(port, () => r(srv)));
}
module.exports = { start };
if (require.main === module) start(Number(process.argv[2]) || 3000).then((s) => console.log('http://localhost:' + s.address().port));
