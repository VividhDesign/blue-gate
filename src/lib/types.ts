export const TURNS = ['left', 'right', 'ahead', 'up', 'down', 'in', 'stop'] as const;
export type Turn = (typeof TURNS)[number];

export interface Step { id: string; turn: Turn; words: string; photo: string; changedAt: string }
export interface Door { id: string; name: string; startNote: string; doorNote: string; steps: Step[] }
/** A place in the list: its last photo only, so the list opens fast on a slow phone. */
export interface Place { id: string; name: string; cover: string; photos: number }
export type StepEdit = Partial<Omit<Step, 'id'>> & { pos?: number };
export interface Pass { id: string; doorId: string; label: string; expiresAt: string; maxVisits: number | null; closed: boolean; opened: number }
export type VisitState = 'walking' | 'stuck' | 'arrived';
export interface Visit { id: string; passId: string; label: string; lang: string; startedAt: string; lastAt: string; stepNo: number; state: VisitState }
export type MarkKind = 'seen' | 'stuck' | 'different' | 'back';
export interface Mark { visitId: string; stepId: string; kind: MarkKind; ms: number; at: string }

/** What a visitor's phone receives. It never holds the owner's name, the pass label or anyone else's visits. */
export interface Walk { key: string; startNote: string; doorNote: string; steps: Step[]; stepNo: number }
export type WalkProblem = 'ended' | 'full' | 'unknown' | 'offline';

export interface NewPass { doorId: string; label: string; hours: number; maxVisits: number | null }
export interface User { email: string }

/** Everything the screens need. One version talks to Amplify, one keeps things on this device. */
export interface Store {
  readonly kind: 'amplify' | 'device';
  user(): Promise<User | null>;
  signUp(email: string, password: string): Promise<string | null>;
  signIn(email: string, password: string): Promise<string | null>;
  signOut(): Promise<void>;
  doors(): Promise<Place[]>;
  door(id: string): Promise<Door | null>;
  saveDoor(door: Omit<Door, 'steps'>): Promise<void>;
  removeDoor(id: string): Promise<void>;
  addSteps(doorId: string, steps: Step[], from: number): Promise<void>;
  editStep(id: string, edit: StepEdit): Promise<void>;
  removeStep(id: string): Promise<void>;
  passes(doorId: string): Promise<Pass[]>;
  makePass(p: NewPass): Promise<string>;
  closePass(id: string): Promise<void>;
  visits(doorId: string): Promise<{ visits: Visit[]; marks: Mark[] }>;
  openWalk(secret: string, lang: string): Promise<Walk | WalkProblem>;
  mark(key: string, stepId: string, kind: MarkKind, ms: number, stepNo: number): Promise<void>;
}
