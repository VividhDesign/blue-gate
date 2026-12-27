import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Turn } from './lib/types';

const PATHS: Record<Turn, string> = {
  left: 'M40 54V30a8 8 0 0 0-8-8H12M22 10 10 22l12 12', right: 'M24 54V30a8 8 0 0 1 8-8h20M42 10l12 12-12 12', ahead: 'M32 56V10M18 24 32 10l14 14',
  up: 'M8 54h12V42h12V30h12V18h12M44 8l12 10-10 12', down: 'M8 12h12v12h12v12h12v12h10M56 36v14H42', in: 'M30 8h24v48H30M8 32h30M26 20l12 12-12 12', stop: 'M32 58C20 44 14 35 14 26a18 18 0 0 1 36 0c0 9-6 18-18 32zM32 20v12',
};
export const Arrow = ({ turn, size = 64 }: { turn: Turn; size?: number }) => <svg className="arrow" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true"><path d={PATHS[turn]} /></svg>;

/** What each screen last showed, so going back and forth is instant and the network only brings it up to date. */
const seen = new Map<string, unknown>();
export const forget = () => seen.clear();
export const remember = (name: string, d: unknown) => { seen.set(name, d); };

export function useLoad<T>(name: string, fn: () => Promise<T>, deps: unknown[], every = 0): { data: T | undefined; error: string; reload: () => void; put: (d: T) => void } {
  const [data, setData] = useState<T | undefined>(() => seen.get(name) as T | undefined), set = (d: T) => { seen.set(name, d); setData(d); }, [error, setError] = useState(''), [n, bump] = useState(0), live = useRef(0);
  useEffect(() => {
    const me = ++live.current; let t: ReturnType<typeof setTimeout>;
    const run = async () => { try { const d = await fn(); if (live.current === me) { set(d); setError(''); } } catch (e) { if (live.current === me) setError((e as Error).message); } if (every && live.current === me) t = setTimeout(run, document.hidden ? every * 5 : every); };
    void run(); return () => { live.current++; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n]);
  return { data, error, reload: () => bump((x) => x + 1), put: (d) => { live.current++; set(d); } };
}
export const ago = (iso: string) => { const s = (Date.now() - Date.parse(iso)) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`; };
export const go = (path: string) => { location.hash = '#' + path; };
export const Bar = ({ children, back }: { children?: ReactNode; back?: string }) => <header className="bar"><a href={back ? '#' + back : '#/'} className="logo" aria-label={back ? 'Back' : 'Blue Gate, home'}>{back ? <svg width="22" height="22" viewBox="0 0 22 22"><path d="M14 3 6 11l8 8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg> : <Gate />}<b>{back ? 'Back' : 'Blue Gate'}</b></a>{children}</header>;
export const Gate = () => <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><path d="M1 26V7l3-3 3 3v19zM19 26V7l3-3 3 3v19z" fill="#f2b21f" /><path d="M8 9h4.500v15H8zM13.500 9H18v15h-4.500z" fill="currentColor" /></svg>;
