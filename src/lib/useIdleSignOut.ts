'use client';

import { useEffect } from 'react';
import { signOut } from 'firebase/auth';
import { firebaseAuth } from './firebase-client';

const IDLE_LIMIT_MS = 8 * 60 * 60 * 1000; // 8 hours
const CHECK_EVERY_MS = 60_000;
const STORAGE_KEY = 'easytech-last-active';

export function markActive() {
  try { localStorage.setItem(STORAGE_KEY, String(Date.now())); } catch { /* storage blocked */ }
}

/** True when the last activity is over 8 hours old, or was never recorded. */
export function isIdleExpired() {
  try { return Date.now() - Number(localStorage.getItem(STORAGE_KEY)) > IDLE_LIMIT_MS; }
  catch { return false; }
}

/**
 * Sign out after 8 hours without interaction (shared-computer safety). The time is
 * stored, so it still counts while the browser is closed or the computer sleeps.
 */
export function useIdleSignOut(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let leaving = false;
    const check = async () => {
      if (leaving || !isIdleExpired()) return;
      leaving = true;
      await signOut(firebaseAuth).catch(() => undefined);
      window.location.replace('/login');
    };
    // Check first: the click that wakes an expired session must not renew it.
    const onActivity = () => { if (isIdleExpired()) void check(); else markActive(); };
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    const events = ['click', 'keydown', 'touchstart'] as const;
    events.forEach((event) => window.addEventListener(event, onActivity, { passive: true }));
    document.addEventListener('visibilitychange', onVisible);
    const timer = setInterval(() => void check(), CHECK_EVERY_MS);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      events.forEach((event) => window.removeEventListener(event, onActivity));
    };
  }, [enabled]);
}
