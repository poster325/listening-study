/**
 * Synthesized placeholder audio (demo excerpts and the sound-check tone).
 * Generated in the browser as WAV blobs so no external files are needed.
 */
import { DEMO_EXCERPT_SECONDS } from '../config/demo';
import { resolveAssetUrl } from './runtime';

const SAMPLE_RATE = 22050;
const cache = new Map<string, string>();

function encodeWav(channels: Float32Array[]): Blob {
  const numCh = channels.length;
  const len = channels[0].length;
  const buffer = new ArrayBuffer(44 + len * numCh * 2);
  const v = new DataView(buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + len * numCh * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, numCh, true);
  v.setUint32(24, SAMPLE_RATE, true);
  v.setUint32(28, SAMPLE_RATE * numCh * 2, true);
  v.setUint16(32, numCh * 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, len * numCh * 2, true);
  let o = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

function tone(out: Float32Array, startS: number, durS: number, freq: number, amp: number) {
  const start = Math.floor(startS * SAMPLE_RATE);
  const n = Math.floor(durS * SAMPLE_RATE);
  const attack = 0.02 * SAMPLE_RATE;
  for (let i = 0; i < n && start + i < out.length; i++) {
    const env = Math.min(1, i / attack) * Math.exp((-3 * i) / n);
    const t = i / SAMPLE_RATE;
    out[start + i] += amp * env * (Math.sin(2 * Math.PI * freq * t) + 0.25 * Math.sin(4 * Math.PI * freq * t));
  }
}

/** Placeholder "excerpt": a plain arpeggio. Not music for research use. */
function demoExcerpt(n: number): string {
  const len = DEMO_EXCERPT_SECONDS * SAMPLE_RATE;
  const ch = new Float32Array(len);
  const root = [220, 196, 247, 175][(n - 1) % 4];
  const steps = [1, 1.25, 1.5, 2, 1.5, 1.25];
  const beat = 0.4;
  for (let k = 0; k * beat < DEMO_EXCERPT_SECONDS - 0.5; k++) tone(ch, k * beat, 0.6, root * steps[k % steps.length], 0.18);
  return URL.createObjectURL(encodeWav([ch]));
}

/** Neutral test sound: soft tone left, right, then both; loops cleanly. */
function testSound(): string {
  const dur = 3.6;
  const len = Math.floor(dur * SAMPLE_RATE);
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  tone(L, 0.1, 0.8, 523.25, 0.22);
  tone(R, 1.3, 0.8, 523.25, 0.22);
  tone(L, 2.5, 0.8, 659.25, 0.16);
  tone(R, 2.5, 0.8, 659.25, 0.16);
  return URL.createObjectURL(encodeWav([L, R]));
}

/** Resolves a configured audio source to a playable URL. */
export function playableUrl(src: string): string {
  if (src.startsWith('generated:')) {
    if (!cache.has(src)) {
      const m = /^generated:demo-(\d+)$/.exec(src);
      if (m) cache.set(src, demoExcerpt(Number(m[1])));
      else if (src === 'generated:test') cache.set(src, testSound());
      else throw new Error(`Unknown generated audio ${src}`);
    }
    return cache.get(src)!;
  }
  return resolveAssetUrl(src);
}
