import { useSyncExternalStore } from 'react';

export type Pos = { lat: number; lng: number; acc: number; at: number };
type GpsState = { pos: Pos | null; err: string; busy: boolean; perm: PermissionState | 'unsupported' | 'unknown' };
let st: GpsState = { pos: null, err: '', busy: false, perm: 'unknown' };
const subs = new Set<() => void>();
const set = (p: Partial<GpsState>) => { st = { ...st, ...p }; subs.forEach((f) => f()); };
export const useGps = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => st);

(async () => {
  try {
    if (!('geolocation' in navigator)) return set({ perm: 'unsupported' });
    const p = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
    if (p) { set({ perm: p.state }); p.onchange = () => set({ perm: p.state }); }
  } catch { /* ignore */ }
})();

/** Reads the real device position. No simulated coordinates. */
export function locate(): Promise<Pos> {
  return new Promise((res, rej) => {
    if (!('geolocation' in navigator)) { set({ err: 'This device has no GPS support in the browser.' }); return rej(new Error('unsupported')); }
    set({ busy: true });
    let done = false;
    const to = setTimeout(() => { if (!done) { done = true; set({ busy: false, err: 'Location timed out. Move to open sky and try again.' }); rej(new Error('timeout')); } }, 20000);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (done) return; done = true; clearTimeout(to);
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
        set({ pos, err: '', busy: false });
        res(pos);
      },
      (e) => {
        if (done) return; done = true; clearTimeout(to);
        const err = e.code === 1 ? 'Location permission denied. Allow location for this site in your browser settings, then try again.' : e.code === 3 ? 'Location timed out. Move to open sky and try again.' : 'Location is unavailable right now.';
        set({ busy: false, err, pos: null });
        rej(new Error(err));
      },
      { enableHighAccuracy: true, timeout: 18000, maximumAge: 0 },
    );
  });
}
