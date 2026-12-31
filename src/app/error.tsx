"use client";

export default function Failed({ reset }: { reset: () => void }) {
  return (
    <main className="failed" role="alert">
      <h1>Something went wrong on this page.</h1>
      <button className="btn" onClick={reset}>Try again</button>
      <button className="btn plain" onClick={() => location.assign("/")}>Go to the home page</button>
    </main>
  );
}
