import type { Snapshot, Status } from '../types';
import type { Champion } from '../components/ChampionBanner';
export const CACHE_KEY: string;
export function validSnapshot(data: unknown, status: unknown): boolean;
export function validChampion(value: unknown): value is Champion;
export function readSnapshot(storage: Storage): {data: Snapshot; status: Status; champion: Champion | null} | null;
export function saveSnapshot(storage: Storage, value: {data: Snapshot; status: Status; champion: Champion | null}): boolean;
