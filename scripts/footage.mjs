// Generates both clips with Seedance 2.5 via the Higgsfield CLI, then prepares them for the site.
//   npm run footage:cost                                    price only, spends nothing
//   npm run footage                                         generate, extract, swap in (SPENDS CREDITS)
//   npm run footage -- --hero a.mp4 --loader b.mp4 --source name   use existing clips
// Optional: --resolution 720p|1080p   --poster 0..1 (position of the still)
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : (process.argv[i + 1] ?? true);
};
const RES = arg('resolution', '1080p');

const HERO = `Low-slung mid-engine performance car in a pure black studio void, deep glossy metallic paint. Camera locked off at wheel height, slowly circling the car one full 360 degree orbit at perfectly constant speed. The car stays centered and exactly the same size for the entire rotation, nothing else moves. Behind and around the car, clouds of magenta and cyan powder and ink burst outward from centre in extreme slow motion, and that coloured light spills onto the bodywork: the paint picks up magenta on one side and cyan on the other as it turns. A single hard overhead strip light rakes down the length of the car, its sharp mirror reflection travelling continuously along the flank and over the curve of the panels. Anamorphic commercial cinematography, long lens, shallow depth of field falling off behind the car. No handheld drift, no camera shake, no zoom. Crushed true black at the frame edges, the car emerges from nothing. One continuous take, no cuts, no text, no logos.`;
const LOADER = `Tight macro pass travelling along the bodywork of the same car as the reference video, matching its paint and lighting exactly. Hard strip light slides down the glossy flank, across the wheel, over the intake, with the same magenta and cyan colour spill. Smooth constant lateral camera move, anamorphic macro lens, very shallow depth of field, pure black background, true black shadows. One continuous take, no cuts, no text, no logos.`;

function run(cmd, args, { capture = false } = {}) {
  const r = spawnSync(cmd, args, { stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit', encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} exited with ${r.status}\n${r.stdout ?? ''}`);
  return r.stdout;
}

function findFfmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  if (!spawnSync('ffmpeg', ['-version']).error) return 'ffmpeg';
  // A fresh winget install is not on PATH until the terminal restarts.
  const root = join(process.env.LOCALAPPDATA ?? '', 'Microsoft/WinGet/Packages');
  const hit = existsSync(root) && readdirSync(root, { recursive: true }).find((f) => /ffmpeg\.exe$/i.test(f));
  if (hit) return join(root, hit);
  throw new Error('ffmpeg not found. Install it or set FFMPEG.');
}

function higgsfield(args) {
  // npm installs a .cmd shim on Windows, which spawn cannot launch directly; call its JS entry instead.
  if (process.platform !== 'win32') return run('higgsfield', args, { capture: true });
  const entry = join(process.env.APPDATA, 'npm/node_modules/@higgsfield/cli/bin/higgsfield.js');
  return run(process.execPath, [entry, ...args], { capture: true });
}

const heroArgs = ['seedance_2_5', '--mode', 't2v', '--prompt', HERO, '--duration', '30', '--resolution', RES, '--aspect_ratio', '16:9', '--bitrate_mode', 'high', '--generate_audio', 'false'];
const loaderArgs = ['seedance_2_5', '--prompt', LOADER, '--duration', '5', '--resolution', RES === '1080p' ? '720p' : RES, '--aspect_ratio', '16:9', '--generate_audio', 'false'];

async function generate(args, file) {
  if (existsSync(file)) return console.log(`Reusing ${file}. Delete it to generate again.`), file;
  const out = higgsfield(['generate', 'create', ...args, '--wait', '--wait-timeout', '40m']);
  writeFileSync(`${file}.log`, out);
  const url = out.match(/https?:\/\/[^\s"']+\.mp4[^\s"']*/)?.[0];
  if (!url) throw new Error(`No video URL in the response, see ${file}.log`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  console.log(`Saved ${file}`);
  return file;
}

async function prepare(hero, loader, source) {
  const ffmpeg = findFfmpeg();
  rmSync('public/frames', { recursive: true, force: true });
  mkdirSync('public/frames', { recursive: true });
  // Four workers, each encoding every fourth frame. frame_pts names files by their index at 15 fps.
  await Promise.all([0, 1, 2, 3].map((k) => new Promise((resolve, reject) => {
    const vf = `fps=15,select='eq(mod(n,4),${k})',scale='min(1600,iw)':-2:flags=lanczos`;
    spawn(ffmpeg, ['-v', 'error', '-y', '-i', hero, '-vf', vf, '-fps_mode', 'passthrough', '-enc_time_base', '1:15', '-c:v', 'libwebp', '-quality', '50', '-compression_level', '4', '-frame_pts', '1', 'public/frames/%04d.webp'], { stdio: 'inherit' })
      .on('error', reject)
      .on('close', (code) => (code ? reject(new Error(`ffmpeg exited with ${code}`)) : resolve()));
  })));
  const frames = readdirSync('public/frames').length;
  const still = Math.round(Number(arg('poster', 0)) * (frames - 1));
  run(ffmpeg, ['-v', 'error', '-y', '-i', `public/frames/${String(still).padStart(4, '0')}.webp`, '-c:v', 'libwebp', '-quality', '84', 'public/poster.webp']);
  run(ffmpeg, ['-v', 'error', '-y', '-i', loader, '-an', '-vf', "scale='min(1280,iw)':-2", '-c:v', 'libx264', '-crf', '23', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'public/loader.mp4']);
  const probe = spawnSync(ffmpeg, ['-i', 'public/frames/0000.webp'], { encoding: 'utf8' }).stderr;
  const [, width, height] = probe.match(/ (\d{3,5})x(\d{3,5})/).map(Number);
  writeFileSync('src/footage.json', JSON.stringify({ source, version: Date.now().toString(36), frames, width, height }, null, 2) + '\n');
  console.log(`${frames} frames at ${width}x${height}, source: ${source}`);
}

mkdirSync('footage', { recursive: true });
if (process.argv.includes('--cost')) {
  console.log('hero  ', higgsfield(['generate', 'cost', ...heroArgs]).trim());
  console.log('loader', higgsfield(['generate', 'cost', ...loaderArgs, '--mode', 't2v']).trim(), '(before the reference video)');
} else {
  const own = arg('hero');
  const hero = own ?? (await generate(heroArgs, 'footage/hero-seedance.mp4'));
  const loader = arg('loader') ?? (await generate([...loaderArgs, '--mode', 'omni_reference', '--video-references', hero], 'footage/loader-seedance.mp4'));
  await prepare(hero, loader, arg('source', own ? 'local' : 'seedance_2_5'));
}
