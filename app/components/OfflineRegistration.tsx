'use client';
import { useEffect } from 'react';
export default function OfflineRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const base = process.env.NEXT_PUBLIC_BASE_PATH || '';
    void navigator.serviceWorker.register(base + '/sw.js', { scope: base + '/' }).catch(() => {});
  }, []);
  return null;
}
