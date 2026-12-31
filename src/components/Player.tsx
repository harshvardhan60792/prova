"use client";

import { RATES, type Speaker, type SpeechState } from "@/lib/speech";
import Glass from "./Glass";
import Menu from "./Menu";

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d={d} /></svg>;

export interface Part { label: string; play: () => void }

/** The audio player that takes the place of the toolbar while listening. */
export default function Player({ s, speaker, parts, onClose }: { s: SpeechState; speaker: Speaker; parts: Part[]; onClose: () => void }) {
  const faster = RATES[(RATES.indexOf(s.rate) + 1) % RATES.length];
  return (
    <Glass className="tools player">
      <div>
        <button aria-label="Start again" title="Start again" onClick={() => speaker.go(0)}><Icon d="M12 5V1.6L6.6 6.2 12 10.8V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z" /></button>
        <button aria-label="Previous sentence" title="Previous sentence" onClick={() => speaker.go(s.index - 1)}><Icon d="M12 6v12l-8.5-6zM21 6v12l-8.5-6z" /></button>
        <button className="btn" aria-label={s.playing ? "Pause" : "Play"} title={s.playing ? "Pause" : "Play"} onClick={() => speaker.toggle()}><Icon d={s.playing ? "M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" : "M8 5v14l11-7z"} /></button>
        <button aria-label="Next sentence" title="Next sentence" onClick={() => speaker.go(s.index + 1)}><Icon d="M12 6v12l8.5-6zM3 6v12l8.5-6z" /></button>
        <span className="count" aria-label={`Sentence ${s.index + 1} of ${s.count}`}>{s.index + 1} / {s.count}</span>
      </div>
      <div>
        <button className="rate" aria-label={`Speed ${s.rate}. Change to ${faster}`} title="Speed" onClick={() => speaker.rate(faster)}>{s.rate}×</button>
        <Menu label="Read" quiet items={parts.map((p) => ({ label: p.label, run: p.play }))} />
        {s.voices.length > 1 && <Menu label="Voice" quiet items={s.voices.map((v) => ({ label: v.name, note: v.id === s.voice ? "On" : undefined, run: () => speaker.voice(v.id) }))} />}
        <button aria-label="Close player" title="Close" onClick={onClose}><Icon d="M18.3 7.1 16.9 5.7 12 10.6 7.1 5.7 5.7 7.1l4.9 4.9-4.9 4.9 1.4 1.4 4.9-4.9 4.9 4.9 1.4-1.4-4.9-4.9z" /></button>
      </div>
    </Glass>
  );
}
