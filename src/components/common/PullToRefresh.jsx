import { useState, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import logService, { LOGS_EVENT } from '../../services/logService';
import beverageService from '../../services/beverageService';

const PULL_THRESHOLD = 72;
const MAX_PULL = 115;

// Komponen Pull-to-Refresh khusus PWA mobile saat halaman ditarik ke bawah di posisi paling atas
export default function PullToRefresh({ children }) {
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const startYRef = useRef(null);
  const pullingRef = useRef(false);

  const handleTouchStart = (e) => {
    if (isRefreshing) return;
    if (window.scrollY <= 0 && e.touches.length === 1) {
      startYRef.current = e.touches[0].clientY;
      pullingRef.current = true;
    } else {
      startYRef.current = null;
      pullingRef.current = false;
    }
  };

  const handleTouchMove = (e) => {
    if (!pullingRef.current || startYRef.current === null || isRefreshing) return;
    if (window.scrollY > 0) {
      pullingRef.current = false;
      setPullDistance(0);
      return;
    }

    const delta = e.touches[0].clientY - startYRef.current;
    if (delta > 0) {
      // Efek redaman agar tarikan terasa natural
      const damped = Math.min(MAX_PULL, delta * 0.55);
      setPullDistance(damped);
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = async () => {
    if (!pullingRef.current || isRefreshing) return;
    pullingRef.current = false;
    startYRef.current = null;

    if (pullDistance >= PULL_THRESHOLD) {
      setIsRefreshing(true);
      setPullDistance(54);
      try {
        await Promise.allSettled([
          logService.getAll(),
          beverageService.getAll(),
        ]);
        window.dispatchEvent(new Event(LOGS_EVENT));
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) await reg.update().catch(() => {});
        }
      } finally {
        setTimeout(() => {
          setIsRefreshing(false);
          setPullDistance(0);
        }, 450);
      }
    } else {
      setPullDistance(0);
    }
  };

  const readyToRefresh = pullDistance >= PULL_THRESHOLD;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="relative"
    >
      {/* Indikator Pull-to-Refresh */}
      <div
        className="flex items-center justify-center overflow-hidden transition-all duration-200 pointer-events-none"
        style={{
          height: `${pullDistance}px`,
          opacity: pullDistance > 8 ? Math.min(1, pullDistance / 48) : 0,
        }}
      >
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-sky-200 shadow-sm text-xs font-semibold text-sky-700">
          <RefreshCw
            className={`w-3.5 h-3.5 text-sky-500 transition-transform ${
              isRefreshing ? 'animate-spin' : ''
            }`}
            style={{
              transform: isRefreshing
                ? undefined
                : `rotate(${Math.min(180, pullDistance * 2.5)}deg)`,
            }}
          />
          <span>
            {isRefreshing
              ? 'Menyegarkan data...'
              : readyToRefresh
                ? 'Lepaskan untuk refresh'
                : 'Tarik ke bawah untuk refresh'}
          </span>
        </div>
      </div>

      {children}
    </div>
  );
}
