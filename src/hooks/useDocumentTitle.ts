import { useEffect } from 'react';
import { pageTitle } from '../lib/head';

/** CSR pages: the shell has a generic <title>; set the real one after mount. */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = pageTitle(title);
  }, [title]);
}
