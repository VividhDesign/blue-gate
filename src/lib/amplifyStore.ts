import { createClient } from '@aws-amplifygen3/backend-client-js';
import { newSecret, sha256 } from './secret';
import type { Door, Mark, MarkKind, NewPass, Pass, Place, Step, StepEdit, Store, Visit, Walk, WalkProblem } from './types';

type Row = Record<string, any>;
const WAITING = 'blue-gate:presses';
const toStep = (r: Row): Step => ({ id: r.id, turn: r.turn, words: r.words, photo: r.photo, changedAt: new Date(r.changed_at).toISOString() });
const toDoor = (r: Row): Door => ({ id: r.id, name: r.name, startNote: r.start_note, doorNote: r.door_note, steps: (r.steps ?? []).sort((a: Row, b: Row) => a.pos - b.pos).map(toStep) });

/** Amplify Gen 3: Postgres behind the Data API, with row level security deciding who sees what. */
export class AmplifyStore implements Store {
  readonly kind = 'amplify' as const;
  private api;
  constructor(url: string, key: string) { this.api = createClient<any>(url, key); void this.send(); addEventListener('online', () => void this.send()); }
  private async ok<T>(q: PromiseLike<{ data: T; error: { message: string; code?: string } | null }>): Promise<T> { const { data, error } = await q; if (error) { console.error(error.code, error.message); throw new Error('Could not reach your saved doors. Check the internet and try again.'); } return data; }

  async user() { const { data, error } = await this.api.auth.getSession(); if (error) throw new Error('offline'); const u = data?.session?.user; return u ? { email: u.email ?? '' } : null; }
  private say(e: { code?: string; status?: number } | null) {
    if (!e) return null;
    const known: Record<string, string> = { PASSWORD_TOO_SHORT: 'Use at least 8 characters for the password.', INVALID_EMAIL_OR_PASSWORD: 'That email and password do not match.', USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'There is already an account with this email. Sign in instead.', INVALID_EMAIL: 'That email address does not look right.' };
    return known[e.code ?? ''] ?? (e.status === 0 ? 'No internet right now. Try again in a moment.' : 'That did not work. Try again in a moment.');
  }
  async signUp(email: string, password: string) { const { error } = await this.api.auth.signUp.email({ email, password, name: email.split('@')[0] }); return this.say(error as never); }
  async signIn(email: string, password: string) { const { error } = await this.api.auth.signIn.email({ email, password }); return this.say(error as never); }
  async signOut() { await this.api.auth.signOut(); }

  async doors(): Promise<Place[]> {
    const rows = (await this.ok(this.api.from('doors').select('id,name,cover:steps(photo),photos:steps(count)').order('created_at').order('pos', { referencedTable: 'cover', ascending: false }).limit(1, { referencedTable: 'cover' }))) as Row[];
    return rows.map((r) => ({ id: r.id, name: r.name, cover: r.cover?.[0]?.photo ?? '', photos: r.photos?.[0]?.count ?? 0 }));
  }
  async door(id: string) { const r = (await this.ok(this.api.from('doors').select('id,name,start_note,door_note,steps(id,pos,turn,words,photo,changed_at)').eq('id', id).maybeSingle())) as Row | null; return r ? toDoor(r) : null; }
  async saveDoor(d: Omit<Door, 'steps'>) { await this.ok(this.api.from('doors').upsert({ id: d.id, name: d.name, start_note: d.startNote, door_note: d.doorNote }, { onConflict: 'id' })); }
  async removeDoor(id: string) { await this.ok(this.api.from('doors').delete().eq('id', id)); }
  async addSteps(doorId: string, steps: Step[], from: number) { await this.ok(this.api.from('steps').insert(steps.map((s, i) => ({ id: s.id, door_id: doorId, pos: from + i, turn: s.turn, words: s.words, photo: s.photo, changed_at: s.changedAt })))); }
  /** Sends only what changed: a new turn must not send the whole photo again. */
  async editStep(id: string, { changedAt, ...e }: StepEdit) { await this.ok(this.api.from('steps').update(changedAt ? { ...e, changed_at: changedAt } : e).eq('id', id)); }
  async removeStep(id: string) { await this.ok(this.api.from('steps').delete().eq('id', id)); }

  async passes(doorId: string): Promise<Pass[]> { return ((await this.ok(this.api.from('passes').select('id,door_id,label,expires_at,max_visits,closed,visits(count)').eq('door_id', doorId).order('created_at', { ascending: false }))) as Row[]).map((r) => ({ id: r.id, doorId: r.door_id, label: r.label, expiresAt: new Date(r.expires_at).toISOString(), maxVisits: r.max_visits, closed: r.closed, opened: r.visits?.[0]?.count ?? 0 })); }
  async makePass({ doorId, label, hours, maxVisits }: NewPass) { const secret = newSecret(); await this.ok(this.api.from('passes').insert({ door_id: doorId, label, secret_hash: await sha256(secret), max_visits: maxVisits, expires_at: new Date(Date.now() + hours * 36e5).toISOString() })); return secret; }
  async closePass(id: string) { await this.ok(this.api.from('passes').update({ closed: true }).eq('id', id)); }
  async visits(doorId: string) {
    const rows = (await this.ok(this.api.from('visits').select('id,pass_id,lang,step_no,state,started_at,last_at,passes(label),marks(step_id,kind,ms,at)').eq('door_id', doorId).order('started_at', { ascending: false }).limit(200))) as Row[];
    const visits: Visit[] = rows.map((r) => ({ id: r.id, passId: r.pass_id, label: r.passes?.label ?? '', lang: r.lang, stepNo: r.step_no, state: r.state, startedAt: new Date(r.started_at).toISOString(), lastAt: new Date(r.last_at).toISOString() }));
    const marks: Mark[] = rows.flatMap((r) => (r.marks as Row[]).map((m) => ({ visitId: r.id, stepId: m.step_id, kind: m.kind, ms: m.ms, at: new Date(m.at).toISOString() })));
    return { visits, marks };
  }

  async openWalk(secret: string, lang: string): Promise<Walk | WalkProblem> {
    const slot = 'walk:' + (await sha256(secret)), key = sessionStorage.getItem(slot) ?? newSecret();
    const { data, error } = await this.api.rpc('open_walk', { secret, visitor_key: key, visitor_lang: lang });
    if (error) return 'offline'; const r = data as Row; if (r.problem) return r.problem;
    sessionStorage.setItem(slot, key); return { key, startNote: r.startNote, doorNote: r.doorNote, stepNo: r.stepNo, steps: r.steps.map((s: Row) => ({ ...s, changedAt: new Date(s.changedAt).toISOString() })) };
  }
  /** Lanes often have no signal, so a press waits on the phone and goes out when it can. The walk itself never waits. They are
   *  kept until they arrive, so closing the page at the door does not lose the last press. */
  private waiting: Row[] = JSON.parse(localStorage.getItem(WAITING) ?? '[]'); private sending = false;
  private keep() { localStorage.setItem(WAITING, JSON.stringify(this.waiting)); }
  async mark(key: string, stepId: string, kind: MarkKind, ms: number, stepNo: number) { this.waiting.push({ visitor_key: key, step: stepId, what: kind, took_ms: Math.round(ms), at_step: stepNo }); this.keep(); void this.send(); }
  private async send() { if (this.sending) return; this.sending = true; while (this.waiting.length) { const { error } = await this.api.rpc('mark_walk', this.waiting[0]); if (error) { setTimeout(() => void this.send(), 4000); break; } this.waiting.shift(); this.keep(); } this.sending = false; }
}
