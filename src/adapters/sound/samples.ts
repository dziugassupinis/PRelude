/** Loads the recordings, all of them only after the player switched the sound on. */
import type { Instrument } from '../../core/score.ts';

interface Note { readonly midi: number; readonly cents: number; readonly file: string }
const at = (file: string) => `./assets/sound/${file}`;

export function buildSamples(context: BaseAudioContext) {
  const buffers = new Map<string, AudioBuffer>(); let notes: Partial<Record<Instrument, Note[]>> = {};
  const load = async (name: string): Promise<AudioBuffer> => { const answer = await fetch(at(`${name}.mp3`)); if (!answer.ok) throw new Error(`${name}: ${answer.status}`); const one = await context.decodeAudioData(await answer.arrayBuffer()); buffers.set(name, one); return one; };
  return {
    get: (name: string) => buffers.get(name),
    load,
    /** A missing file only means one sound less. */
    async loadAll(names: readonly string[]): Promise<void> { await Promise.all(names.map((name) => load(name).catch((error: unknown) => { console.warn(error); }))); },
    async loadNotes(): Promise<void> { const list = await (await fetch(at('notes.json'))).json() as Record<Instrument, Note[]>; notes = list; await this.loadAll(Object.values(list).flat().map(({ file }) => file)); },
    /** The recorded note closest to the wanted one, and how much faster it has to run to match. */
    note(instrument: Instrument, midi: number): { buffer: AudioBuffer; rate: number } | null {
      let best: Note | null = null; for (const one of notes[instrument] ?? []) if (buffers.has(one.file) && (!best || Math.abs(one.midi - midi) < Math.abs(best.midi - midi))) best = one;
      return best && { buffer: buffers.get(best.file)!, rate: 2 ** ((midi - best.midi - best.cents / 100) / 12) };
    },
    /** A recording that can go round for ever, because its end melts into its beginning. */
    endless(name: string, melt = 3): AudioBuffer | null {
      const whole = buffers.get(name); if (!whole) return null;
      const over = Math.floor(melt * whole.sampleRate), length = whole.length - over, out = context.createBuffer(whole.numberOfChannels, length, whole.sampleRate);
      for (let c = 0; c < whole.numberOfChannels; c++) { const from = whole.getChannelData(c), to = out.getChannelData(c); to.set(from.subarray(0, length)); for (let i = 0; i < over; i++) { const t = i / over * Math.PI / 2; to[i] = from[i]! * Math.sin(t) + from[length + i]! * Math.cos(t); } }
      return out;
    },
  };
}
export type Samples = ReturnType<typeof buildSamples>;
