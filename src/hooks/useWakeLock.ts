import { useEffect, useRef, useState } from 'react';

interface WakeLockState {
  supported: boolean;
  isLocked: boolean;
}

/**
 * Acquires a Screen Wake Lock while `active` is true so the display does not
 * dim or sleep during a ride. Automatically re-acquires if the tab regains visibility.
 */
export function useWakeLock(active: boolean): WakeLockState {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [isLocked, setIsLocked] = useState(false);
  const sentinelRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!supported) return;

    let cancelled = false;

    const release = async () => {
      const sentinel = sentinelRef.current;
      sentinelRef.current = null;
      if (sentinel) {
        try {
          await sentinel.release();
        } catch {
          // Ignore already-released errors
        }
      }
      if (!cancelled) {
        setIsLocked(false);
      }
    };

    const acquire = async () => {
      if (!active || cancelled || document.visibilityState !== 'visible') return;
      if (sentinelRef.current) return;
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (cancelled) {
          await sentinel.release();
          return;
        }
        sentinelRef.current = sentinel;
        setIsLocked(true);
        sentinel.addEventListener('release', () => {
          sentinelRef.current = null;
          if (!cancelled) {
            setIsLocked(false);
          }
        });
      } catch {
        if (!cancelled) {
          setIsLocked(false);
        }
      }
    };

    if (active) {
      void acquire();
    } else {
      void release();
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && active) {
        void acquire();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      void release();
    };
  }, [active, supported]);

  return { supported, isLocked };
}
