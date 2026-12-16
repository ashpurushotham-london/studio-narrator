import { useEffect } from 'react';

/** Reloads the page when a newer version of the app has been deployed, so nobody keeps playing an old copy. */
export function useUpdateCheck(busy: boolean) {
  useEffect(() => {
    const loaded = document.querySelector('script[type="module"][src*="/assets/index-"]')?.getAttribute('src');
    if (!loaded) return; // dev server
    const check = async () => {
      if (busy || document.hidden) return;
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}index.html`, { cache: 'no-store' });
        const latest = (await res.text()).match(/assets\/index-[^"']+\.js/)?.[0];
        if (latest && !loaded.endsWith(latest)) location.reload();
      } catch {
        /* offline: try again later */
      }
    };
    check();
    const t = setInterval(check, 45_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', check);
    };
  }, [busy]);
}
