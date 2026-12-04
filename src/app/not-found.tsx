import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md p-8 text-center">
      <h2 className="text-lg font-bold">Not found.</h2>
      <p className="mt-2 text-sm opacity-80">That page or game doesn’t exist.</p>
      <Link href="/" className="mt-4 inline-block rounded bg-yellow-500 px-4 py-2 text-black">
        Back home
      </Link>
    </div>
  );
}
