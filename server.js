const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { loadState, saveState, statusFromEnv, nextRun, generatePost, publishFacebook, publishTikTok } = require('./lib/agent');

const root = __dirname;
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
const stateFile = path.join(root, '.data', 'state.json');
let state = loadState(stateFile);
let running = false;
let lastScheduleKey = '';

function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 50_000) throw new Error('Request too large'); }
  return JSON.parse(raw || '{}');
}

async function runAgent(publish = false) {
  if (running) throw new Error('The agent is already generating a post');
  running = true;
  try {
    let post = await generatePost(state.campaign, process.env);
    if (post.imageUrl.startsWith('data:image/')) {
      const id = Date.now().toString(36);
      fs.mkdirSync(path.join(root, 'public', 'generated'), { recursive: true });
      fs.writeFileSync(path.join(root, 'public', 'generated', `${id}.png`), Buffer.from(post.imageUrl.split(',')[1], 'base64'));
      post.imageUrl = `/generated/${id}.png`;
    }
    if (process.env.PUBLIC_BASE_URL && post.imageUrl.startsWith('/')) post.imageUrl = new URL(post.imageUrl, process.env.PUBLIC_BASE_URL).href;
    const results = {};
    const connected = statusFromEnv(process.env);
    if (publish && connected.facebook) results.facebook = await publishFacebook(post, process.env);
    if (publish && connected.tiktok) results.tiktok = await publishTikTok(post, process.env);
    const item = { id: Date.now().toString(36), createdAt: new Date().toISOString(), ...post, published: publish, platforms: Object.keys(results) };
    state.history = [item, ...state.history].slice(0, 20);
    saveState(stateFile, state);
    return item;
  } finally { running = false; }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/state' && req.method === 'GET') return json(res, 200, { ...state, connected: statusFromEnv(process.env), nextRun: nextRun(state.schedule), running });
    if (url.pathname === '/api/settings' && req.method === 'PUT') {
      const body = await readJson(req);
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(body.schedule?.time) || !Intl.supportedValuesOf('timeZone').includes(body.schedule?.timezone)) return json(res, 400, { error: 'Invalid schedule' });
      state.schedule = { enabled: Boolean(body.schedule.enabled), time: body.schedule.time, timezone: body.schedule.timezone };
      state.campaign = { ...state.campaign, ...body.campaign };
      saveState(stateFile, state); return json(res, 200, { ok: true });
    }
    if (url.pathname === '/api/generate' && req.method === 'POST') return json(res, 200, await runAgent(false));
    if (url.pathname === '/api/publish' && req.method === 'POST') return json(res, 200, await runAgent(true));
    const requested = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = path.join(root, 'public', path.normalize(requested).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(path.join(root, 'public')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return json(res, 404, { error: 'Not found' });
    const type = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type }); fs.createReadStream(file).pipe(res);
  } catch (error) { json(res, 500, { error: error.message }); }
});

setInterval(() => {
  const now = new Date();
  const local = new Intl.DateTimeFormat('sv-SE', { timeZone: state.schedule.timezone, dateStyle: 'short', timeStyle: 'short', hour12: false }).format(now);
  const key = `${local.slice(0, 10)} ${state.schedule.time}`;
  if (state.schedule.enabled && local.slice(11, 16) === state.schedule.time && key !== lastScheduleKey) { lastScheduleKey = key; runAgent(true).catch(console.error); }
}, 30_000).unref();

if (require.main === module) server.listen(Number(process.env.PORT) || 3000, () => console.log(`ConveyPlus Agent ready at http://localhost:${process.env.PORT || 3000}`));
module.exports = server;
