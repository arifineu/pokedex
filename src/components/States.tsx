import type { ReactNode } from 'react';

/** Inline error with a retry button (CSR pages). */
export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-(--radius-card) bg-surface px-6 py-10 text-center shadow-soft">
      <p className="font-display text-xl font-semibold">Something went wrong</p>
      <p className="text-ink-muted">{message}</p>
      <button type="button" className="btn-pill bg-accent" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-12 text-center">
      <span aria-hidden="true" className="pokeball block size-24 opacity-20" />
      <p className="font-display text-xl font-semibold">{title}</p>
      {children}
    </div>
  );
}
