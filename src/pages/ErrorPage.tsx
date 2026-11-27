export function ErrorPage({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <section role="alert" className="mx-auto flex max-w-xl flex-col items-center gap-4 py-16 text-center">
      <h1 className="text-3xl">Something went wrong</h1>
      <p className="text-ink-muted">{message}</p>
      <button type="button" className="btn-pill bg-accent" onClick={onRetry}>
        Try again
      </button>
    </section>
  );
}
