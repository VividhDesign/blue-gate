import type { Mark, Step, Visit } from './types';

export interface StepReport {
  step: Step; no: number;
  people: number;            // visits that got a result at this step since its picture last changed
  stuck: number;             // of those, how many pressed "I can't find it" or went back
  different: number;         // how many said the place no longer looks like the picture
  medianSec: number | null;  // usual time from seeing the step to pressing "I see it"
  before: { people: number; stuck: number } | null; // the same count for the picture this one replaced
}

const median = (v: number[]) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

function count(marks: Mark[]) {
  const people = new Set<string>(), stuck = new Set<string>(), different = new Set<string>();
  for (const m of marks) { people.add(m.visitId); if (m.kind === 'stuck' || m.kind === 'back') stuck.add(m.visitId); if (m.kind === 'different') { stuck.add(m.visitId); different.add(m.visitId); } }
  return { people: people.size, stuck: stuck.size, different: different.size };
}

/** One line per step: who got through it and who got lost there, split at the moment its picture changed. */
export function report(steps: Step[], marks: Mark[]): StepReport[] {
  return steps.map((step, i) => {
    const mine = marks.filter((m) => m.stepId === step.id), now = mine.filter((m) => m.at >= step.changedAt), old = mine.filter((m) => m.at < step.changedAt);
    const c = count(now), b = count(old);
    return { step, no: i + 1, ...c, medianSec: median(now.filter((m) => m.kind === 'seen').map((m) => m.ms / 1000)), before: b.people ? { people: b.people, stuck: b.stuck } : null };
  });
}

/** The one step most worth fixing, or null when nobody is getting lost. */
export function worst(reports: StepReport[]): StepReport | null {
  const bad = reports.filter((r) => r.stuck > 0 && r.stuck / r.people >= 0.2);
  return bad.sort((a, b) => b.stuck / b.people - a.stuck / a.people || b.stuck - a.stuck)[0] ?? null;
}

/** A step whose new picture has clearly helped. */
export const fixed = (r: StepReport) => !!r.before && r.before.stuck > 0 && r.people >= 3 && r.stuck / r.people < r.before.stuck / r.before.people / 2;

export function advice(r: StepReport): string {
  if (r.different > 0) return `${r.different === 1 ? 'One person says' : `${r.different} people say`} this place looks different now. Take a new photo.`;
  if (r.step.turn === 'left' || r.step.turn === 'right') return 'Retake this photo from a few steps earlier, so people see the turn before they reach it.';
  if (r.step.turn === 'ahead') return 'Add a step in between, so people know they are still on the right way.';
  return 'Retake this photo standing further back, so people can see what is around it.';
}

export const arrivedShare = (v: Visit[]) => { const done = v.filter((x) => x.state === 'arrived').length; return { done, all: v.length }; };
