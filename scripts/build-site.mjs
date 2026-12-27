// Builds site/dist, the download page, from site/ and a release APK.
// Usage: node scripts/build-site.mjs [apk]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const SITE = 'https://finance-tracker.pcstack.top';
// The release key's certificate. Android refuses an update signed with any other key.
const SIGNER = '313c7f71e337d2a26c0fd45d37e51de1d8323b04815b5d2720a5a998715c8098';

const apk = process.argv[2] ?? 'android/app/build/outputs/apk/release/app-release.apk';
const out = 'site/dist';
const { version, android } = JSON.parse(readFileSync('app.json', 'utf8')).expo;

const sdk = process.env.ANDROID_HOME ?? path.join(homedir(), 'AppData/Local/Android/Sdk');
const tools = path.join(sdk, 'build-tools', readdirSync(path.join(sdk, 'build-tools')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1));
const run = (file, ...args) => execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1e8 });

const about = run(path.join(tools, process.platform === 'win32' ? 'aapt2.exe' : 'aapt2'), 'dump', 'badging', apk);
const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin/java') : 'java';
const signers = [...run(java, '-jar', path.join(tools, 'lib/apksigner.jar'), 'verify', '--print-certs', apk)
  .matchAll(/certificate SHA-256 digest: ([0-9a-f]{64})/g)].map((match) => match[1]);

const problems = [
  !about.includes(`versionName='${version}'`) && `It isn't version ${version}. Build it again.`,
  !about.includes(`versionCode='${android.versionCode}'`) && `Its version code isn't ${android.versionCode}. Run npm run prebuild and build it again.`,
  (!signers.length || signers.some((signer) => signer !== SIGNER)) && 'It isn’t signed with the release key.',
  about.includes("'android.permission.INTERNET'") && 'It has internet permission, which the page says it does not.',
  !about.includes("'arm64-v8a'") && 'It isn’t built for phones.',
].filter(Boolean);
if (problems.length) {
  console.error([`Not publishing ${apk}:`, ...problems].join('\n  '));
  process.exit(1);
}

const bytes = readFileSync(apk);
const file = `finance-tracker-${version}.apk`;
const values = {
  VERSION: version,
  FILE: file,
  APK: `/download/${file}`,
  SIZE: `${Math.round(bytes.length / 1e6)} MB`,
  DATE: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
  SHA256: createHash('sha256').update(bytes).digest('hex'),
};
const html = readFileSync('site/index.template.html', 'utf8').replace(/\{\{(\w+)\}\}/g, (tag, key) => {
  if (!(key in values)) throw new Error(`No value for ${tag}`);
  return values[key];
});

rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/download`, { recursive: true });
cpSync('site/static', out, { recursive: true });
cpSync(apk, `${out}/download/${file}`);
writeFileSync(`${out}/index.html`, html);
writeFileSync(`${out}/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
writeFileSync(`${out}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE}/</loc></url></urlset>\n`);
console.log(`Built ${out}: ${file}, ${values.SIZE}, SHA-256 ${values.SHA256}`);
