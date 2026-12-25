import { useEffect, useState } from 'react';

export function UpdateToast() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [updateFn, setUpdateFn] = useState<(() => Promise<void>) | null>(null);

  useEffect(() => {
    let active = true;
    import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (!active) return;
        const updateSW = registerSW({
          immediate: true,
          onNeedRefresh() {
            if (active) setNeedRefresh(true);
          },
        });
        setUpdateFn(() => updateSW);
      })
      .catch(() => {
        /* SW registration unavailable in non-PWA / dev contexts */
      });
    return () => {
      active = false;
    };
  }, []);

  if (!needRefresh || !updateFn) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 kf-panel px-4 py-2.5 flex items-center gap-3 text-[12.5px]"
      role="status"
      aria-live="polite"
    >
      <span style={{ color: 'var(--text-muted)' }}>Update ready</span>
      <button
        type="button"
        onClick={() => void updateFn()}
        className="px-2.5 py-1 rounded-md font-medium cursor-pointer"
        style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}
      >
        Reload
      </button>
      <button
        type="button"
        onClick={() => setNeedRefresh(false)}
        className="text-[11.5px] cursor-pointer"
        style={{ color: 'var(--text-dim)' }}
      >
        Later
      </button>
    </div>
  );
}
