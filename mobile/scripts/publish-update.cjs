// One PC command: export the JS/assets, then sign and upload each platform from this machine.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function fail(message) { process.stderr.write(`${message}\n`); process.exit(2); }

const opts = { platform: 'all', rollout: 0, message: '', channel: 'production' };
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const key = args[i];
  if (!['--message', '--rollout', '--platform', '--channel', '--key', '--server'].includes(key) || !args[i + 1]) {
    fail(`Unknown or incomplete option: ${key}`);
  }
  opts[key.slice(2)] = args[++i];
}
opts.rollout = Number(opts.rollout);
if (!Number.isInteger(opts.rollout) || opts.rollout < 0 || opts.rollout > 100) fail('--rollout must be 0 to 100.');
if (!['android', 'ios', 'all'].includes(opts.platform)) fail('--platform must be android, ios, or all.');
if (!/^[A-Za-z0-9_-]{1,32}$/.test(opts.channel)) fail('--channel must be 1 to 32 letters, numbers, _ or -.');
if (!opts.message.trim() || opts.message.length > 300) fail('Give --message with 1 to 300 characters.');

const server = opts.server || process.env.STEER_UPDATES_SERVER || 'https://steer-engine.onrender.com';
let endpoint;
try { endpoint = new URL(server); } catch { fail('STEER_UPDATES_SERVER must be a public HTTPS URL.'); }
if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash || endpoint.pathname !== '/') {
  fail('STEER_UPDATES_SERVER must be a public HTTPS origin with no path or credentials.');
}
const keyPath = opts.key || process.env.STEER_UPDATES_PRIVATE_KEY_FILE;
if (!keyPath || !fs.existsSync(keyPath)) fail('Set STEER_UPDATES_PRIVATE_KEY_FILE to the private key outside the repo, or pass --key.');
if (!process.env.STEER_ADMIN_TOKEN) fail('Set STEER_ADMIN_TOKEN to a signed-in admin access token.');

const mobileDir = path.resolve(__dirname, '..');
const engineDir = path.resolve(mobileDir, '..', 'engine');
const expoCli = path.join(mobileDir, 'node_modules', 'expo', 'bin', 'cli');
const publisher = path.join(engineDir, 'scripts', 'publish_update.py');
const config = require(path.join(mobileDir, 'app.json')).expo;
const runtime = config.runtimeVersion;
if (typeof runtime !== 'string' || !runtime.trim()) fail('Set a fixed expo.runtimeVersion in app.json before publishing.');
if (!fs.existsSync(expoCli)) fail('Install mobile dependencies before publishing (npm install).');

const env = { ...process.env, STEER_RELEASE_BUILD: '1', EXPO_PUBLIC_API_URL: server,
  STEER_UPDATES_SERVER: server, STEER_UPDATES_PRIVATE_KEY_FILE: path.resolve(keyPath) };
const dist = path.join(mobileDir, 'dist');
const run = (bin, argv, cwd) => {
  const result = spawnSync(bin, argv, { cwd, env, stdio: 'inherit', shell: false });
  if (result.error) fail(`${bin} could not start: ${result.error.message}`);
  if (result.status !== 0) process.exit(result.status || 1);
};

process.stdout.write(`Exporting ${opts.platform} for runtime ${runtime}.\n`);
run(process.execPath, [expoCli, 'export', '--platform', opts.platform, '--output-dir', dist], mobileDir);
for (const platform of opts.platform === 'all' ? ['android', 'ios'] : [opts.platform]) {
  process.stdout.write(`Signing and uploading ${platform}; initial rollout ${opts.rollout}%.\n`);
  run('uv', ['run', 'python', publisher, '--platform', platform, '--runtime-version', runtime,
    '--dist', dist, '--channel', opts.channel, '--rollout', String(opts.rollout), '--message', opts.message], engineDir);
}
