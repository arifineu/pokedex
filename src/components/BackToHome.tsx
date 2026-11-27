import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { LAST_LIST_PAGE_KEY } from '../pages/HomePage';

/** Only ever "/" or "/?page=N": never follow arbitrary stored values. */
const LIST_URL = /^\/(\?page=[1-9]\d{0,5})?$/;

/**
 * "← Back to Pokédex". SSR and the first client render use "/", so they match.
 * After mount, upgrade to the last list page the home page remembered.
 */
export function BackToHome() {
  const [href, setHref] = useState('/');
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(LAST_LIST_PAGE_KEY);
      if (saved && LIST_URL.test(saved)) setHref(saved);
    } catch {
      // storage disabled: keep "/"
    }
  }, []);

  return (
    <Link to={href} className="btn-pill mb-6 text-sm">
      <span aria-hidden="true">←</span> Back to Pokédex
    </Link>
  );
}
