"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Report to your error tracking in production. Do not log secrets.
    // eslint-disable-next-line no-console
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-md p-8 text-center" role="alert">
      <h2 className="text-lg font-bold">Something went wrong.</h2>
      <p className="mt-2 text-sm opacity-80">The app hit an unexpected error. Your data is safe.</p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 rounded bg-yellow-500 px-4 py-2 text-black"
      >
        Try again
      </button>
    </div>
  );
}
