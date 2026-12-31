/** Marks the Checker's quote inside a text, ignoring case, spacing and punctuation. */
export default function Quoted({ text, quote }: { text: string; quote: string }) {
  const words = quote.match(/[\p{L}\p{N}]+/gu);
  if (!words) return <>{text}</>;
  const m = new RegExp(words.join("[^\\p{L}\\p{N}]+"), "iu").exec(text);
  if (!m) return <>{text}</>;
  return <>{text.slice(0, m.index)}<mark>{m[0]}</mark>{text.slice(m.index + m[0].length)}</>;
}
