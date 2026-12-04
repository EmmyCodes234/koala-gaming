"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body>
        <div className="mx-auto max-w-md p-8 text-center" role="alert">
          <h2 className="text-lg font-bold">Koala. hit a problem.</h2>
          <p className="mt-2 text-sm opacity-80">Please try again.</p>
          <button
            type="button"
            onClick={reset}
            className="mt-4 rounded bg-yellow-500 px-4 py-2 text-black"
          >
            Reload
          </button>
        </div>
      </body>
    </html>
  );
}
