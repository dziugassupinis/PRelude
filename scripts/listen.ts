/**
 * Lets a bot walk and records everything the player would hear, faster than real time.
 * node scripts/listen.ts [seconds]   WAIT=12 stands still first. FROM=mountain or FROM=moon begins in that world, FROM=island,30,-62 in the middle of it. TOUCH=1 touches every jellyfish it can reach and the northern lights, and picks up the shell. Writes shots/walk.wav and shots/walk.png, and prints how loud each part is.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const seconds = Number(process.argv[2] ?? 240), server = await createServer({ server: { port: 5233 }, logLevel: 'error' }); await server.listen();
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-webgpu', '--use-angle=metal'] }), page = await browser.newPage({ viewport: { width: 640, height: 400 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 300)); });
await page.goto(`${server.resolvedUrls!.local[0]}?fixed`); await page.waitForSelector('body[data-ready]', { timeout: 45_000 });
const { wav, picture, rows } = await page.evaluate(async ([seconds, wait, from, touches]) => {
  type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
  const { game } = window as Any, path = '/src/adapters/sound/sound.ts', { buildDesk } = await import(/* @vite-ignore */ path) as Any, RATE = 32_000, STEP = 1 / 25, offline = new OfflineAudioContext(2, seconds * RATE, RATE), desk = buildDesk(offline), { journey, body } = game.visit;
  await desk.load(); await desk.samples.load('prelude'); game.hold(true); game.ears.hear = (noise: Any) => desk.events.hear(noise); game.ears.react = (event: Any) => { marks.push(`${event.type}${event.chapter ? ` ${event.chapter}` : ''} ${offline.currentTime.toFixed(1)}`); desk.react(event); }; game.ears.step = (ground: string) => desk.events.step(ground); game.ears.update = (dt: number) => desk.update(dt, journey, body);
  const marks: string[] = [], stories: number[] = []; game.begin(); const [world, story, z] = from.split(','); if (world) { await game.jump(world, Number(story ?? 0), Number(z ?? -2.6)); if (!story) journey.time = 0; } const idle = Number(wait); game.bot(idle === 0);
  for (let t = STEP; t < seconds - 0.1; t += STEP) void offline.suspend(t).then(() => { if (t > idle) game.bot(true); game.advance(STEP); if (touches && (['friend', 'sky'].includes(game.visit.within) && Math.round(t / STEP) % 50 === 0 || game.visit.within === 'shell' && !marks.some((one) => one.startsWith('touch')))) { marks.push(`touch ${offline.currentTime.toFixed(1)}`); game.touch(); } if (Math.round(t / STEP) % 25 === 0) stories.push(journey.index * 100 + Math.round(journey.story)); return offline.resume(); });
  const sound = await offline.startRendering(), [left, right] = [sound.getChannelData(0), sound.getChannelData(1)], db = (v: number) => (20 * Math.log10(v + 1e-6)).toFixed(0), rows: string[] = [marks.join(', ')];
  for (let s = 0; s + 5 <= seconds; s += 5) { let sum = 0, top = 0; for (let i = s * RATE; i < (s + 5) * RATE; i++) { sum += (left[i]! ** 2 + right[i]! ** 2) / 2; top = Math.max(top, Math.abs(left[i]!), Math.abs(right[i]!)); } rows.push(`${String(s).padStart(4)} s  ${db(Math.sqrt(sum / (5 * RATE))).padStart(4)} dB, loudest ${db(top)} dB, story ${stories[s] ?? ''}`); }
  // A picture of the sound: time to the right, pitch upwards, brightness is loudness.
  const canvas = Object.assign(document.createElement('canvas'), { width: 1600, height: 512 }), ink = canvas.getContext('2d')!, N = 2048, image = ink.createImageData(1600, 512);
  for (let x = 0; x < 1600; x++) {
    const from = Math.floor(x / 1600 * (left.length - N)), re = new Float32Array(N), im = new Float32Array(N); for (let i = 0; i < N; i++) { let j = 0; for (let b = 0; b < 11; b++) j |= ((i >> b) & 1) << (10 - b); re[j] = left[from + i]! * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); }
    for (let size = 2; size <= N; size *= 2) for (let i = 0; i < N; i += size) for (let k = 0; k < size / 2; k++) { const a = -2 * Math.PI * k / size, c = Math.cos(a), d = Math.sin(a), p = i + k + size / 2, xr = re[p]! * c - im[p]! * d, xi = re[p]! * d + im[p]! * c; re[p] = re[i + k]! - xr; im[p] = im[i + k]! - xi; re[i + k] = re[i + k]! + xr; im[i + k] = im[i + k]! + xi; }
    for (let y = 0; y < 512; y++) { const bin = Math.floor(2 * 400 ** (y / 512) * 1.2) , power = 20 * Math.log10(Math.hypot(re[bin]!, im[bin]!) / N * 4 + 1e-7), v = Math.max(0, Math.min(1, (power + 95) / 75)), p = ((511 - y) * 1600 + x) * 4; image.data[p] = 255 * v ** 0.8; image.data[p + 1] = 255 * v ** 1.8; image.data[p + 2] = 160 * (1 - v) * v * 4; image.data[p + 3] = 255; }
  }
  ink.putImageData(image, 0, 0);
  const pcm = new Int16Array(left.length * 2); for (let i = 0; i < left.length; i++) { pcm[i * 2] = Math.max(-1, Math.min(1, left[i]!)) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, right[i]!)) * 32767; }
  const bytes = new Uint8Array(pcm.buffer); let text = ''; for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { wav: btoa(text), picture: canvas.toDataURL('image/png').split(',')[1]!, rows };
}, [seconds, Number(process.env.WAIT ?? 0), process.env.FROM ?? '', process.env.TOUCH ?? ''] as const);
const data = Buffer.from(wav, 'base64'), head = Buffer.alloc(44); head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(32_000, 24); head.writeUInt32LE(128_000, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(data.length, 40);
writeFileSync('shots/walk.wav', Buffer.concat([head, data])); writeFileSync('shots/walk.png', Buffer.from(picture, 'base64')); console.log(rows.join('\n'));
await browser.close(); await server.close();
