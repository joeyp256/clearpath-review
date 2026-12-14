"use client";

import "./globals.css";

/** Last resort when the root layout itself fails (e.g. the header can't load the current user). */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-muted/30 p-6 font-sans">
        <div className="max-w-md space-y-4 rounded-xl border bg-white p-8 text-center">
          <h1 className="text-lg font-semibold">ClearPath Review is having trouble</h1>
          <p className="text-sm text-gray-600">We couldn&apos;t load the app. Work you already saved isn&apos;t affected. Try again in a moment.</p>
          <button onClick={() => retry()} className="rounded-lg bg-black px-4 py-2 text-sm font-medium text-white">
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
