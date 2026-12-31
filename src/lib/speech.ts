/** One sentence to read aloud, and the claim it belongs to. */
export interface Piece { id: string; text: string }
export interface Voice { id: string; name: string }
export interface SpeechState { index: number; count: number; playing: boolean; rate: number; voice: string; voices: Voice[]; at: string | null }

export const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
const NATURAL: Voice[] = [{ id: "hannah", name: "Hannah, natural" }, { id: "austin", name: "Austin, natural" }];
const LIMIT = 190;

/** Splits text into sentences, and any very long sentence at a comma or space. */
export function sentences(text: string): string[] {
  const raw = "Segmenter" in Intl
    ? [...new Intl.Segmenter(undefined, { granularity: "sentence" }).segment(text)].map((s) => s.segment)
    : text.match(/[^.!?]+[.!?]*\s*/g) ?? [text];
  return raw.flatMap((s) => {
    const out: string[] = [];
    let rest = s.trim();
    while (rest.length > LIMIT) {
      const head = rest.slice(0, LIMIT);
      const cut = Math.max(head.lastIndexOf(", "), head.lastIndexOf("; "));
      const at = cut > 60 ? cut + 1 : head.lastIndexOf(" ") > 0 ? head.lastIndexOf(" ") : LIMIT;
      out.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    return rest ? [...out, rest] : out;
  });
}

const SCRIPTS: [RegExp, string][] = [[/[\u0900-\u097f]/, "hi"], [/[\u0980-\u09ff]/, "bn"], [/[\u0b80-\u0bff]/, "ta"], [/[\u0c00-\u0c7f]/, "te"], [/[\u0600-\u06ff]/, "ar"], [/[\u3040-\u30ff]/, "ja"], [/[\uac00-\ud7af]/, "ko"], [/[\u4e00-\u9fff]/, "zh"], [/[\u0400-\u04ff]/, "ru"]];
export const languageOf = (text: string) => SCRIPTS.find(([re]) => re.test(text))?.[1] ?? "en";

/** Devices ship a few lifelike voices among many robotic ones. This puts the lifelike ones first. */
export function score(v: { name: string; localService: boolean }): number {
  const n = v.name.toLowerCase();
  if (/natural|neural/.test(n)) return 100;
  if (/premium/.test(n)) return 90;
  if (/enhanced|siri/.test(n)) return 80;
  if (/google/.test(n)) return 60;
  if (/samantha|daniel|karen|moira|ava|allison/.test(n)) return 40;
  if (/espeak|david|zira|mark|albert|fred|junior|ralph|zarvox|trinoids|whisper|bells|boing|bubbles|cellos|jester|organ|superstar|wobble|bad news|good news|bahh/.test(n)) return 0;
  return v.localService ? 20 : 45;
}

/**
 * Reads a list of sentences aloud. It keeps its place, so pausing, changing the
 * speed or the voice carries on from the same word instead of starting over.
 */
export class Speaker {
  state: SpeechState;
  private pieces: Piece[] = [];
  private turn = 0;
  private offset = 0;
  private audio: HTMLAudioElement | null = null;
  private utterance: SpeechSynthesisUtterance | null = null;
  private clips = new Map<string, Promise<string>>();
  private device: SpeechSynthesisVoice[] = [];
  private lang = "en";
  /** Off for the rest of the visit once the natural voice has failed. */
  private natural = true;

  constructor(private changed: (s: SpeechState) => void) {
    this.state = { index: 0, count: 0, playing: false, rate: 1, voice: "", voices: [], at: null };
    if ("speechSynthesis" in window) speechSynthesis.addEventListener("voiceschanged", this.list);
  }

  private set(p: Partial<SpeechState>) {
    this.state = { ...this.state, ...p };
    this.changed(this.state);
  }

  private list = () => {
    const all = "speechSynthesis" in window ? speechSynthesis.getVoices() : [];
    this.device = all.filter((v) => v.lang.toLowerCase().startsWith(this.lang)).sort((a, b) => score(b) - score(a)).slice(0, 6);
    const voices = [
      ...(this.lang === "en" && this.natural ? NATURAL : []),
      ...this.device.map((v) => ({ id: v.voiceURI, name: v.name.replace(/^Microsoft |\s*\(.*\)$|\s+Online.*$/g, "") + (score(v) >= 80 ? ", natural" : "") })),
    ];
    this.set({ voices, voice: voices.some((v) => v.id === this.state.voice) ? this.state.voice : voices[0]?.id ?? "" });
  };

  /** Loads what to read and starts at once. */
  load(pieces: Piece[], index = 0) {
    this.halt();
    this.pieces = pieces;
    this.lang = languageOf(pieces.map((p) => p.text).join(" "));
    this.list();
    this.offset = 0;
    this.set({ count: pieces.length });
    this.go(index);
  }

  /** The claim starts here in the current list, or -1. */
  find(id: string) { return this.pieces.findIndex((p) => p.id === id); }

  go(index: number) {
    if (!this.pieces.length) return;
    this.offset = 0;
    this.set({ index: Math.min(Math.max(index, 0), this.pieces.length - 1) });
    this.play();
  }

  toggle() { if (this.state.playing) this.pause(); else this.play(); }

  pause() {
    this.turn++;
    if (this.audio && !this.audio.paused) this.audio.pause();
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    this.set({ playing: false });
  }

  rate(rate: number) {
    this.set({ rate });
    if (this.isNatural()) { if (this.audio) this.audio.playbackRate = rate; }
    else if (this.state.playing) this.play();
  }

  voice(voice: string) {
    const { playing } = this.state;
    this.halt();
    this.set({ voice });
    if (playing) this.play();
  }

  stop() {
    this.halt();
    this.set({ playing: false, at: null, count: 0 });
  }

  dispose() {
    this.halt();
    if ("speechSynthesis" in window) speechSynthesis.removeEventListener("voiceschanged", this.list);
    for (const c of this.clips.values()) c.then((u) => URL.revokeObjectURL(u)).catch(() => {});
  }

  private isNatural = () => NATURAL.some((v) => v.id === this.state.voice);

  private halt() {
    this.turn++;
    if (this.audio) { this.audio.pause(); this.audio.removeAttribute("src"); }
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }

  private clip(text: string) {
    const key = `${this.state.voice} ${text}`;
    let c = this.clips.get(key);
    if (!c) {
      c = fetch("/api/speak", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, voice: this.state.voice }) })
        .then(async (r) => { if (!r.ok) throw new Error("no voice"); return URL.createObjectURL(await r.blob()); });
      this.clips.set(key, c);
      c.catch(() => this.clips.delete(key));
    }
    return c;
  }

  private play() {
    const piece = this.pieces[this.state.index];
    if (!piece) return;
    const turn = ++this.turn;
    this.set({ playing: true, at: piece.id });
    const next = () => {
      if (turn !== this.turn) return;
      if (this.state.index + 1 < this.pieces.length) this.go(this.state.index + 1);
      else { this.offset = 0; this.set({ playing: false, index: 0, at: null }); }
    };
    if (this.isNatural()) this.playClip(piece, turn, next);
    else this.playDevice(piece, turn, next);
  }

  private async playClip(piece: Piece, turn: number, next: () => void) {
    const audio = (this.audio ??= new Audio());
    try {
      const url = await this.clip(piece.text);
      if (turn !== this.turn) return;
      if (audio.src !== url) audio.src = url;
      audio.onended = next;
      audio.playbackRate = this.state.rate;
      await audio.play();
      audio.playbackRate = this.state.rate;
      const after = this.pieces[this.state.index + 1];
      if (after && turn === this.turn) this.clip(after.text).catch(() => {});
    } catch (e) {
      if (turn !== this.turn) return;
      if ((e as Error).name === "NotAllowedError") { this.set({ playing: false }); return; } // the browser wants another tap
      // Carry on in the best voice this device has.
      this.natural = false;
      this.list();
      if (this.device.length) this.play(); else this.set({ playing: false });
    }
  }

  private playDevice(piece: Piece, turn: number, next: () => void) {
    if (!("speechSynthesis" in window)) { this.set({ playing: false }); return; }
    speechSynthesis.cancel();
    const from = this.offset;
    const u = (this.utterance = new SpeechSynthesisUtterance(piece.text.slice(from)));
    const v = this.device.find((x) => x.voiceURI === this.state.voice);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = this.lang;
    u.rate = this.state.rate;
    u.onboundary = (e) => { if (turn === this.turn && e.name !== "sentence") this.offset = from + e.charIndex; };
    u.onend = next;
    u.onerror = (e) => { if (turn === this.turn && e.error !== "interrupted" && e.error !== "canceled") this.set({ playing: false }); };
    // Chrome can swallow a sentence spoken in the same instant as a cancel.
    setTimeout(() => { if (turn === this.turn && this.utterance === u) speechSynthesis.speak(u); }, 40);
  }
}
