"use client";

// Shown if a page crashes, instead of a blank screen. Nothing about the error is sent anywhere.
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <>
      <div className="bg" />
      <div className="crash" role="alert">
        <h1>Something went wrong</h1>
        <p>Your saved chats are safe. Try again, or reload the page.</p>
        <button className="btn" onClick={() => retry()}>Try again</button>
      </div>
    </>
  );
}
