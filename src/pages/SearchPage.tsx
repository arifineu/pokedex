import { useEffect } from 'react';
import { pageTitle } from '../lib/head';

/** CSR placeholder: the real page (debounce, states, results) arrives in batch 10. */
export function SearchPage() {
  useEffect(() => {
    document.title = pageTitle('Search');
  }, []);
  return (
    <section>
      <h1 className="text-3xl font-bold">Search</h1>
      <p className="mt-2">Coming in batch 10.</p>
    </section>
  );
}
