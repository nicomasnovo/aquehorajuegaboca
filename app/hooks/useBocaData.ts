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

  const inFlight = useRef(false);
  const lastAttempt = useRef(0);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    lastAttempt.current = Date.now();
    setLoading(true);
    setError('');

    try {
      let previous: {data: Snapshot; status: Status; champion: Champion | null} | null = null;
      try { previous = readSnapshot(window.localStorage); } catch { /* storage unavailable */ }
      if (previous) {
        setData(current => current && Date.parse(current.updatedAt || '') > Date.parse(previous!.data.updatedAt || '') ? current : previous!.data);
        setStatus(previous.status);
        setChampion(validChampion(previous.champion) ? previous.champion : null);
        setCached(true);
      }
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

      const version = Date.now();
      // Cargar config
      const configRes = await fetchWithTimeout(`${basePath}/data-config.json?v=${version}`);
      if (!configRes.ok) {
        throw new Error('No se pudo leer la configuración de datos.');
      }
      const config = await configRes.json() as { baseUrl?: string };
      const base = (config.baseUrl || `${basePath}/data`).replace(/\/$/, '');

      // Cargar datos en paralelo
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
      const nextChampion = validChampion(championValue) ? championValue : null;
      setData(d);
      setStatus(s);
      setChampion(nextChampion);
      setCached(false);
      try { saveSnapshot(window.localStorage, {data: d, status: s, champion: nextChampion}); } catch { /* storage unavailable */ }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los datos.');
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onResume = () => {
      if (!document.hidden && Date.now() - lastAttempt.current >= 10000) void refresh();
    };
    const onOnline = () => { void refresh(); };
    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onResume);
    window.addEventListener('pageshow', onResume);
    document.addEventListener('visibilitychange', onResume);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onResume);
      window.removeEventListener('pageshow', onResume);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, [refresh]);

  return { data, status, loading, error, refresh, champion, cached };
}
