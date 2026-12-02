import { useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, hashPassword, uid, nowIso, COLORS, type User } from './db';
import { UserError } from './actions';

const KEY = 'shiftmark.session';
const subs = new Set<() => void>();
let current = localStorage.getItem(KEY);
export function setSession(id: string | null) {
  current = id;
  if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY);
  subs.forEach((f) => f());
}
export const useSessionId = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => current);

/** undefined = loading, null = logged out */
export function useMe(): User | null | undefined {
  const id = useSessionId();
  const u = useLiveQuery(async () => (id ? (await db.users.get(id)) ?? null : null), [id]);
  return u;
}

export async function signUp(f: { name: string; email: string; password: string; profession: string; cscs: string }) {
  const email = f.email.trim().toLowerCase();
  if (!f.name.trim()) throw new UserError('Enter your full name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserError('Enter a valid email address.');
  if (f.password.length < 6) throw new UserError('Your password needs at least 6 characters.');
  const { hash, salt } = await hashPassword(f.password);
  const id = uid();
  await db.transaction('rw', db.users, async () => {
    if (await db.users.where('email').equals(email).count()) throw new UserError('There is already a profile with this email on this device. Log in instead.');
    const n = await db.users.count();
    const u: User = {
      id, name: f.name.trim(), email, pwHash: hash, pwSalt: salt, role: n === 0 ? 'admin' : 'worker',
      profession: f.profession.trim(), phone: '', address: '', cscs: f.cscs.replace(/\D/g, ''), utr: '', emName: '', emPhone: '',
      bankName: '', accountName: '', sortCode: '', accountNumber: '', iban: '', taxNote: '', photo: '', color: COLORS[n % COLORS.length],
      active: true, defaultPayType: 'hourly', defaultRate: 0, createdAt: nowIso(),
    };
    await db.users.add(u);
  });
  setSession(id);
  return id;
}

export async function logIn(emailRaw: string, pw: string) {
  const email = emailRaw.trim().toLowerCase();
  const u = await db.users.where('email').equals(email).first();
  if (!u) throw new UserError('That email and password don’t match a profile on this device.');
  const { hash } = await hashPassword(pw, u.pwSalt);
  if (hash !== u.pwHash) throw new UserError('That email and password don’t match a profile on this device.');
  if (!u.active) throw new UserError('This profile is inactive. Ask an admin on this device to reactivate it.');
  setSession(u.id);
}

export async function changePassword(userId: string, oldPw: string, newPw: string) {
  const u = await db.users.get(userId);
  if (!u) throw new UserError('Profile not found.');
  const { hash } = await hashPassword(oldPw, u.pwSalt);
  if (hash !== u.pwHash) throw new UserError('Current password is wrong.');
  if (newPw.length < 6) throw new UserError('Your password needs at least 6 characters.');
  const n = await hashPassword(newPw);
  await db.users.update(userId, { pwHash: n.hash, pwSalt: n.salt });
}
