import { useEffect } from 'react';

const BRAND = '安心保';

export function usePageTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} · ${BRAND}` : `${BRAND} · 把不确定交给确定的筹划`;
  }, [title]);
}
