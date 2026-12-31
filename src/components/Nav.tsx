import Link from "next/link";
import Glass from "./Glass";

/** The floating bar at the top. `onHome` is given when we are already on the app page. */
export default function Nav({ onHome, action, here }: { onHome?: () => void; action: string; here?: boolean }) {
  return (
    <header className="bar">
      <Glass className="nav">
        {onHome ? <button className="mark" onClick={onHome}>Prova</button> : <Link className="mark" href="/">Prova</Link>}
        <nav>
          <Link href="/how-it-works" aria-current={here ? "page" : undefined}>How it works</Link>
          {onHome ? <button className="btn small" onClick={onHome}>{action}</button> : <Link className="btn small" href="/">{action}</Link>}
        </nav>
      </Glass>
    </header>
  );
}
