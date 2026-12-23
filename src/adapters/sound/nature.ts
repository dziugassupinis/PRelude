/** Sea, wind, rain and the wave, always in step with the weather in the picture. */
import type { Journey } from '../../core/journey.ts';
import { ISLAND, islandWeather, type IslandWeather } from '../../core/island.ts';
import { mix, smooth } from '../../core/noise.ts';
import type { Body } from '../../core/walk.ts';
import type { Samples } from './samples.ts';
import { noise } from './space.ts';

export function buildNature(context: BaseAudioContext, samples: Samples, to: AudioNode) {
  // Everything outside goes through the walls first, while there are walls.
  const walls = context.createBiquadFilter(), outside = context.createGain(); walls.type = 'lowpass'; walls.frequency.value = 260; walls.Q.value = 0.4; outside.gain.value = 0; walls.connect(outside).connect(to);
  const glide = (param: AudioParam, value: number, slow = 0.18) => { param.setTargetAtTime(Math.min(value, param.maxValue), context.currentTime, slow); };
  const beds = new Map<string, { gain: GainNode; tone: BiquadFilterNode; side: StereoPannerNode }>();
  function bed(name: string, buffer: AudioBuffer | null, options: { rate?: number; tone?: BiquadFilterType; at?: number; sharp?: number; from?: number } = {}): void {
    if (!buffer || beds.has(name)) return;
    const { rate = 1, tone: kind = 'lowpass', at = 20_000, sharp = 0.5, from = 0 } = options, source = context.createBufferSource(), tone = context.createBiquadFilter(), gain = context.createGain(), side = context.createStereoPanner();
    Object.assign(source, { buffer, loop: true }); source.playbackRate.value = rate; tone.type = kind; tone.frequency.value = Math.min(at, context.sampleRate / 2 - 100); tone.Q.value = sharp; gain.gain.value = 0;
    source.connect(tone).connect(gain).connect(side).connect(walls); source.start(0, from); beds.set(name, { gain, tone, side });
  }
  const hiss = noise(context, 5, 0.35), rumble = noise(context, 7, 1);
  bed('wind', hiss, { tone: 'bandpass', at: 420, sharp: 0.8 }); bed('howl', hiss, { tone: 'bandpass', at: 640, sharp: 11, from: 2 }); bed('rumble', rumble, { at: 95, sharp: 0.7 });
  let clock = 0, last: IslandWeather = islandWeather(0), closing = 0;

  return {
    /** Where thunder goes in, so a shut door shuts it out too. */ outdoors: walls,
    /** Called when the recordings have arrived. */
    begin(): void {
      bed('surf', samples.endless('surf')); bed('breakers', samples.endless('breakers')); bed('rain', samples.endless('rain'));
      // The same breakers at half speed sound like far more water.
      bed('roar', samples.endless('breakers'), { rate: 0.52, at: 1100, from: 9 });
    },
    update(dt: number, journey: Journey, body: Body): void {
      clock += dt;
      const { chapter: { id }, phase, since, story, door } = journey; let open: number, level: number;
      if (id === 'island') { last = islandWeather(story); closing = 1; open = phase === 'inside' ? 0 : smooth(1.1, 2.5, since); level = mix(0.3, 1, open); if (journey.door > 0) { open *= 1 - 0.06 * door; } }
      else if (id === 'room') { last = islandWeather(0); level = door * 0.28; open = 0.04 * door; }
      else { closing = Math.max(0, closing - dt / (journey.sealed ? 0.9 : 5)); open = 0.55 * closing ** 2; level = 0.62 * closing; }
      glide(outside.gain, level); glide(walls.frequency, 260 * (19_000 / 260) ** open, 0.09);
      const { storm, rain, wind, wave } = last, near = id === 'island' ? smooth(-2, ISLAND.shore, body.z) : 0, gone = smooth(14, 30, story), blow = Math.max(0, (wind - 2) / 22), gust = 0.62 + 0.38 * Math.sin(clock * 0.43) * Math.sin(clock * 0.171 + 2) + 0.16 * Math.sin(clock * 1.3);
      const turn = (x: number, z: number) => { const dx = x - body.x, dz = z - body.z, far = Math.hypot(dx, dz) + 0.01; return (dx * Math.cos(body.yaw) - dz * Math.sin(body.yaw)) / far; };
      const set = (name: string, gain: number, tone?: number, side = 0) => { const one = beds.get(name); if (!one) return; glide(one.gain.gain, gain); if (tone) glide(one.tone.frequency, tone, 0.3); glide(one.side.pan, Math.max(-0.7, Math.min(0.7, side))); };
      set('surf', id === 'island' || id === 'room' ? mix(0.36, 0.72, near) * (1 - 0.8 * gone) : 0, 20_000, turn(0, -90) * 0.4);
      // The sea drags the stones along when it leaves, then grumbles in the distance.
      set('breakers', 0.75 * smooth(12.5, 20, story) * mix(1, 0.32, smooth(28, 38, story)) + 0.3 * wave, mix(9000, 3200, smooth(26, 40, story)), turn(0, -160) * 0.4);
      set('rain', 1.05 * rain ** 1.3, 20_000);
      set('wind', 0.26 * blow ** 1.25 * gust + 0.02, 300 + 420 * blow * gust); set('howl', 0.5 * Math.max(0, storm - 0.25) * gust ** 3, 480 + 340 * gust);
      set('roar', 1.5 * wave ** 1.7, mix(420, 1500, wave)); set('rumble', 0.62 * wave ** 1.4 + 0.1 * storm, mix(70, 130, wave));
    },
  };
}
export type Nature = ReturnType<typeof buildNature>;
