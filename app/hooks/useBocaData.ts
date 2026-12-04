// Hook para cargar y gestionar datos de Boca

import { useState, useEffect, useCallback, useRef } from 'react';
import type { Snapshot, Status } from '../types';
import { readSnapshot, saveSnapshot, validSnapshot, validChampion } from '../utils/snapshot-cache.mjs';
import type { Champion } from '../components/ChampionBanner';

interface UseBocaDataReturn {
  data: Snapshot | null;
  champion: Champion | null;
  status: Status | null;
  loading: boolean;
  cached: boolean;
  error: string;
  refresh: () => Promise<void>;
}

const FETCH_TIMEOUT = 15000; // 15 segundos

/**
 * Fetch con timeout para evitar colgues.
 */
async function fetchWithTimeout(url: string, timeout: number = FETCH_TIMEOUT): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
    });
    return response;
  } finally {
    clearTimeout(id);
  }
}

/**
 * Hook para cargar los datos de Boca desde los JSON estáticos.
 */
export function useBocaData(): UseBocaDataReturn {
  const [champion, setChampion] = useState<Champion | null>(null);
  const [data, setData] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [cached, setCached] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const latest = useRef<{data: Snapshot; status: Status; champion: Champion | null} | null>(null);
  const retryOnReconnect = useRef(false);
  const inFlight = useRef(false);
  const lastAttempt = useRef(0);

  const refresh = useCallback(async function refresh(): Promise<void> {
    if (inFlight.current) return;
    inFlight.current = true;
    lastAttempt.current = Date.now();
    setLoading(true);
    setError('');

    try {
      let previous = latest.current;
      try { const stored = readSnapshot(window.localStorage); if (stored && (!previous || Date.parse(stored.data.updatedAt || '') > Date.parse(previous.data.updatedAt || ''))) previous = stored; } catch { /* storage unavailable */ }
      if (previous) {
        setData(current => current && Date.parse(current.updatedAt || '') > Date.parse(previous!.data.updatedAt || '') ? current : previous!.data);
        setStatus(previous.status);
        setChampion(validChampion(previous.champion) ? previous.champion : null);
        setCached(true);
      }
      if (!navigator.onLine) throw new Error('offline');
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

      const version = Date.now();
      // Cargar config
      const localBase = `${basePath}/data`;
      const config = await fetchWithTimeout(`${basePath}/data-config.json?v=${version}`).then(r => r.ok ? r.json() : null).catch(() => null) as {baseUrl?: string} | null;
      const base = (config?.baseUrl || localBase).replace(/\/$/, '');

      // Cargar datos en paralelo
      const load = async (base: string) => {
      const [dataRes, statusRes, championValue] = await Promise.all([
        fetchWithTimeout(`${base}/boca.json?v=${version}`),
        fetchWithTimeout(`${base}/sync-status.json?v=${version}`),
        fetchWithTimeout(`${base}/champion.json?v=${version}`)
          .then(async r => r.ok ? await r.json() as Champion : null)
          .catch(() => null),
      ]);

      if (!dataRes.ok || !statusRes.ok) {
        throw new Error('No se pudieron cargar los JSON. Se conserva la información ya cargada.');
      }

      const [d, s] = await Promise.all([dataRes.json(), statusRes.json()]) as [Snapshot, Status];

      if (!validSnapshot(d, s)) throw new Error('Los JSON recibidos no tienen el formato esperado.');
      if (previous && Date.parse(previous.data.updatedAt || '') > Date.parse(d.updatedAt || '')) {
        throw new Error('Se conserva una carga local más reciente.');
      }
      return {d,s,championValue};
      };
      const {d,s,championValue} = await load(base).catch(e => { if (base === localBase || !navigator.onLine) throw e; return load(localBase); });
      const nextChampion = validChampion(championValue) ? championValue : null;
      latest.current = {data:d,status:s,champion:nextChampion};
      setData(d);
      setStatus(s);
      setChampion(nextChampion);
      setCached(false);
      setError(navigator.onLine ? '' : 'Sin conexión');
      try { saveSnapshot(window.localStorage, {data: d, status: s, champion: nextChampion}); } catch { /* storage unavailable */ }
    } catch (e) {
      console.warn('Actualización de Boca no disponible:', e);
      setError(navigator.onLine ? 'No se pudo actualizar la información.' : 'Sin conexión');
    } finally {
      inFlight.current = false;
      setLoading(false);
      if (retryOnReconnect.current) { retryOnReconnect.current = false; void refresh(); }
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onResume = () => {
      if (!document.hidden && Date.now() - lastAttempt.current >= 10000) void refresh();
    };
    const onOnline = () => { if (inFlight.current) retryOnReconnect.current = true; else void refresh(); };
    const onOffline = () => { setError('Sin conexión'); };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('focus', onResume);
    window.addEventListener('pageshow', onResume);
    document.addEventListener('visibilitychange', onResume);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('focus', onResume);
      window.removeEventListener('pageshow', onResume);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, [refresh]);

  return { data, status, loading, error, refresh, champion, cached };
}
