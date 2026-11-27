export function ErrorPage({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16" role="alert">
      <h1 className="text-3xl font-bold">Something went wrong</h1>
      <p className="mt-2">{message}</p>
      <button type="button" className="mt-4 underline" onClick={onRetry}>
        Try again
      </button>
    </main>
  );
}
