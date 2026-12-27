import { newSecret, sha256 } from './secret';
import type { Door, Mark, MarkKind, NewPass, Pass, Step, StepEdit, Store, Visit, Walk, WalkProblem } from './types';

interface StoredPass extends Pass { hash: string }
interface StoredVisit extends Visit { keyHash: string; doorId: string }
interface Data { doors: Omit<Door, 'steps'>[]; steps: (Step & { doorId: string; pos: number })[]; passes: StoredPass[]; visits: StoredVisit[]; marks: Mark[] }
const EMPTY = (): Data => ({ doors: [], steps: [], passes: [], visits: [], marks: [] });

/** "Try it on this phone": the same rules as the database, kept in this browser only. No account, nothing sent. */
export class DeviceStore implements Store {
  readonly kind = 'device' as const;
  private db: Promise<IDBDatabase>;
  private turn: Promise<unknown> = Promise.resolve();
  constructor(private name = 'blue-gate') {
    this.db = new Promise((ok, no) => { const r = indexedDB.open(this.name, 1); r.onupgradeneeded = () => r.result.createObjectStore('all'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  }
  private async read(): Promise<Data> { const db = await this.db; return new Promise((ok, no) => { const r = db.transaction('all').objectStore('all').get('data'); r.onsuccess = () => ok(r.result ?? EMPTY()); r.onerror = () => no(r.error); }); }
  /** Changes run one after another, so two quick taps never overwrite each other. */
  private change<T>(fn: (d: Data) => T): Promise<T> {
    const run = this.turn.then(async () => { const d = await this.read(), out = fn(d), db = await this.db; await new Promise<void>((ok, no) => { const t = db.transaction('all', 'readwrite'); t.objectStore('all').put(d, 'data'); t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); return out; });
    this.turn = run.catch(() => undefined); return run;
  }
  async user() { return { email: 'this device' }; }
  async signUp() { return null; }
  async signIn() { return null; }
  async signOut() { /* nobody to sign out */ }

  async doors() { const d = await this.read(); return d.doors.map((x) => { const s = this.stepsOf(d, x.id); return { id: x.id, name: x.name, cover: s.at(-1)?.photo ?? '', photos: s.length }; }); }
  async door(id: string) { const d = await this.read(), x = d.doors.find((y) => y.id === id); return x ? { ...x, steps: this.stepsOf(d, id) } : null; }
  private stepsOf(d: Data, doorId: string): Step[] { return d.steps.filter((s) => s.doorId === doorId).sort((a, b) => a.pos - b.pos).map(({ id, turn, words, photo, changedAt }) => ({ id, turn, words, photo, changedAt })); }
  saveDoor(door: Omit<Door, 'steps'>) { return this.change((d) => { const { id, name, startNote, doorNote } = door, i = d.doors.findIndex((x) => x.id === id), row = { id, name, startNote, doorNote }; if (i < 0) d.doors.push(row); else d.doors[i] = row; }); }
  removeDoor(id: string) { return this.change((d) => { const v = new Set(d.visits.filter((x) => x.doorId === id).map((x) => x.id)); d.doors = d.doors.filter((x) => x.id !== id); d.steps = d.steps.filter((x) => x.doorId !== id); d.passes = d.passes.filter((x) => x.doorId !== id); d.visits = d.visits.filter((x) => x.doorId !== id); d.marks = d.marks.filter((m) => !v.has(m.visitId)); }); }
  addSteps(doorId: string, steps: Step[], from: number) { return this.change((d) => { d.steps.push(...steps.map((s, i) => ({ ...s, doorId, pos: from + i }))); }); }
  editStep(id: string, edit: StepEdit) { return this.change((d) => { const s = d.steps.find((x) => x.id === id); if (s) Object.assign(s, edit); }); }
  removeStep(id: string) { return this.change((d) => { d.steps = d.steps.filter((s) => s.id !== id); d.marks = d.marks.filter((m) => m.stepId !== id); }); }

  async passes(doorId: string) { const d = await this.read(); return d.passes.filter((p) => p.doorId === doorId).map(({ hash: _hash, ...p }) => ({ ...p, opened: d.visits.filter((v) => v.passId === p.id).length })).reverse(); }
  async makePass({ doorId, label, hours, maxVisits }: NewPass) { const secret = newSecret(), hash = await sha256(secret); await this.change((d) => { d.passes.push({ id: crypto.randomUUID(), doorId, label, hash, maxVisits, closed: false, opened: 0, expiresAt: new Date(Date.now() + hours * 36e5).toISOString() }); }); return secret; }
  closePass(id: string) { return this.change((d) => { const p = d.passes.find((x) => x.id === id); if (p) p.closed = true; }); }
  async visits(doorId: string) { const d = await this.read(), visits = d.visits.filter((v) => v.doorId === doorId).sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)), ids = new Set(visits.map((v) => v.id)); return { visits: visits.map(({ keyHash: _k, doorId: _d, ...v }) => v), marks: d.marks.filter((m) => ids.has(m.visitId)) }; }

  async openWalk(secret: string, lang: string): Promise<Walk | WalkProblem> {
    const hash = await sha256(secret), key = sessionStorage.getItem('walk:' + hash) ?? newSecret(), keyHash = await sha256(key);
    return this.change((d): Walk | WalkProblem => {
      const p = d.passes.find((x) => x.hash === hash); if (!p) return 'unknown';
      if (p.closed || p.expiresAt < new Date().toISOString()) return 'ended';
      let v = d.visits.find((x) => x.keyHash === keyHash && x.passId === p.id);
      if (!v) { if (p.maxVisits !== null && d.visits.filter((x) => x.passId === p.id).length >= p.maxVisits) return 'full'; const now = new Date().toISOString(); v = { id: crypto.randomUUID(), keyHash, passId: p.id, doorId: p.doorId, label: p.label, lang, startedAt: now, lastAt: now, stepNo: 0, state: 'walking' }; d.visits.push(v); }
      const door = d.doors.find((x) => x.id === p.doorId)!; sessionStorage.setItem('walk:' + hash, key);
      return { key, startNote: door.startNote, doorNote: door.doorNote, steps: this.stepsOf(d, p.doorId), stepNo: v.stepNo };
    });
  }
  async mark(key: string, stepId: string, kind: MarkKind, ms: number, stepNo: number) {
    const keyHash = await sha256(key);
    return this.change((d) => { const v = d.visits.find((x) => x.keyHash === keyHash); if (!v) return; const total = d.steps.filter((s) => s.doorId === v.doorId).length, at = new Date().toISOString(); d.marks.push({ visitId: v.id, stepId, kind, ms, at }); v.lastAt = at; v.stepNo = Math.max(0, Math.min(stepNo, total)); v.state = stepNo >= total ? 'arrived' : kind === 'stuck' || kind === 'different' ? 'stuck' : 'walking'; });
  }
}
