'use client';

import { useEffect } from 'react';
import { signOut } from 'firebase/auth';
import { firebaseAuth } from './firebase-client';

const IDLE_LIMIT_MS = 8 * 60 * 60 * 1000; // 8 hours

/** Sign out after 8 hours without interaction (shared-computer safety). */
export function useIdleSignOut(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        await signOut(firebaseAuth).catch(() => undefined);
        window.location.replace('/login');
      }, IDLE_LIMIT_MS);
    };
    const events = ['click', 'keydown', 'touchstart'] as const;
    events.forEach((event) => window.addEventListener(event, arm, { passive: true }));
    arm();
    return () => {
      clearTimeout(timer);
      events.forEach((event) => window.removeEventListener(event, arm));
    };
  }, [enabled]);
}
