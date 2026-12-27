import { useRef, useState } from 'react';
import { shrink } from '../lib/photo';
import { SAMPLE } from '../lib/sample';
import { hasBackend, setTrying, store, trying } from '../lib/store';
import { TURNS, type Door, type Step, type StepEdit, type Turn } from '../lib/types';
import { WORDS } from '../lib/words';
import { Arrow, Bar, forget, go, remember, useLoad } from '../ui';
import { Walk } from './Walk';

const asData = async (url: string) => shrink(await (await fetch(url)).blob());

export function Doors({ signedOut }: { signedOut: () => void }) {
  const { data, error } = useLoad('doors', () => store().doors(), []), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const add = async (name: string) => { setBusy(true); setProblem(''); const door: Door = { id: crypto.randomUUID(), name, startNote: '', doorNote: '', steps: [] }; try { await store().saveDoor(door); remember('door:' + door.id, door); go('/door/' + door.id); } catch (e) { setProblem((e as Error).message); setBusy(false); } };
  const addSample = async () => { setBusy(true); setProblem(''); try {
    const now = new Date().toISOString(), steps = await Promise.all(SAMPLE.steps.map(async (st) => ({ ...st, id: crypto.randomUUID(), photo: await asData(st.photo), changedAt: now })));
    const door: Door = { id: crypto.randomUUID(), name: 'Sample: the yellow door', startNote: SAMPLE.startNote, doorNote: SAMPLE.doorNote, steps };
    await store().saveDoor(door); await store().addSteps(door.id, steps, 0); remember('door:' + door.id, door); go('/door/' + door.id);
  } catch (e) { setProblem((e as Error).message); setBusy(false); } };
  return <div className="page"><Bar>{trying() ? hasBackend && <button className="link" onClick={() => { setTrying(false); forget(); signedOut(); }}>Use an account</button> : <button className="link" onClick={async () => { await store().signOut(); forget(); signedOut(); }}>Sign out</button>}</Bar>
    {trying() && <p className="notice">You are trying Blue Gate on this device. Doors and links stay here and open only in this browser.</p>}
    <main><h1>Your doors</h1>{(problem || error) && <p className="error" role="alert">{problem || error}</p>}{!data && !error && <p>Opening</p>}
      <ul className="doors">{data?.map((d) => <li key={d.id}><a href={'#/door/' + d.id}>{d.cover ? <img src={d.cover} alt="" /> : <span className="blank" />}<b>{d.name}</b><small>{d.photos ? `${d.photos} photo${d.photos > 1 ? 's' : ''}` : 'No photos yet'}</small></a></li>)}</ul>
      {data && <><form className="inline" onSubmit={(e) => { e.preventDefault(); const n = String(new FormData(e.currentTarget).get('name')).trim(); if (n) void add(n); }}><label>Name a place<input name="name" maxLength={80} placeholder="Home, the clinic, Nani's flat" required /></label><button className="big" disabled={busy}>Add it</button></form>
        {!data.length && <p>Only looking? <button className="link" disabled={busy} onClick={() => void addSample()}>{busy ? 'Copying the sample' : 'Start from the sample walk'}</button></p>}</>}</main></div>;
}

export function Editor({ id }: { id: string }) {
  const { data: door, error, reload, put } = useLoad('door:' + id, () => store().door(id), [id]), [problem, setProblem] = useState(''), [preview, setPreview] = useState(false), [sure, setSure] = useState(false), pick = useRef<HTMLInputElement>(null);
  /** Shows the change at once and saves it behind; if saving fails, the screen goes back to what is really stored. */
  const safe = async (next: Door, fn: () => Promise<unknown>) => { setProblem(''); put(next); try { await fn(); } catch (e) { setProblem((e as Error).message); reload(); } };
  if (door === undefined) return <div className="page"><Bar back="/doors" /><main><p>{error || 'Opening'}</p></main></div>;
  if (!door) return <div className="page"><Bar back="/doors" /><main><h1>This place is gone</h1><p>It may have been deleted, or it belongs to another account.</p></main></div>;
  if (preview) return <><Walk secret="preview" preview={{ ...door, key: null, stepNo: 0 }} /><button className="close" onClick={() => setPreview(false)}>Close preview</button></>;
  const addPhotos = async (files: FileList | null) => { const from = door.steps.length; try { const steps: Step[] = await Promise.all([...(files ?? [])].slice(0, 30 - from).map(async (f) => ({ id: crypto.randomUUID(), turn: 'ahead' as Turn, words: '', photo: await shrink(f), changedAt: new Date().toISOString() }))); if (steps.length) await safe({ ...door, steps: [...door.steps, ...steps] }, () => store().addSteps(id, steps, from)); } catch (e) { setProblem((e as Error).message); } };
  const about = (e: Partial<Omit<Door, 'steps'>>) => { const next = { ...door, ...e }; void safe(next, () => store().saveDoor(next)); };
  const edit = (i: number, e: StepEdit) => void safe({ ...door, steps: door.steps.map((s, k) => (k === i ? { ...s, ...e } : s)) }, () => store().editStep(door.steps[i].id, e));
  const remove = (i: number) => void safe({ ...door, steps: door.steps.filter((_, k) => k !== i) }, async () => { await store().removeStep(door.steps[i].id); await Promise.all(door.steps.slice(i + 1).map((s, k) => store().editStep(s.id, { pos: i + k }))); });
  const swap = (i: number, j: number) => { const steps = [...door.steps]; [steps[i], steps[j]] = [steps[j], steps[i]]; void safe({ ...door, steps }, () => Promise.all([store().editStep(steps[i].id, { pos: i }), store().editStep(steps[j].id, { pos: j })])); };
  return <div className="page"><Bar back="/doors"><a className="big small" href={'#/share/' + id} aria-disabled={!door.steps.length}>Send a link</a></Bar><main>
    <input className="title" aria-label="Name" defaultValue={door.name} maxLength={80} onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== door.name) about({ name }); }} />
    {(problem || error) && <p className="error" role="alert">{problem || error}</p>}
    <label className="wide">Where should they start?<input defaultValue={door.startNote} maxLength={200} placeholder="Get down at the bus stop and look for a green pharmacy." onBlur={(e) => { if (e.target.value !== door.startNote) about({ startNote: e.target.value.trim() }); }} /></label>
    <ol className="steps">{door.steps.map((s, i) => <StepCard key={s.id} s={s} i={i} last={i === door.steps.length - 1} save={(e) => edit(i, e)} remove={() => remove(i)} up={() => swap(i, i - 1)} down={() => swap(i, i + 1)} onError={setProblem} />)}
      <li className="add"><button onClick={() => pick.current?.click()}><svg width="44" height="44" viewBox="0 0 44 44"><path d="M22 8v28M8 22h28" /></svg>{door.steps.length ? 'Add the next photo' : 'Add your first photo'}</button><p>Walk the way yourself. At each place where someone could go wrong, take one photo of what they should look for.</p><input ref={pick} type="file" accept="image/*" multiple hidden onChange={(e) => { void addPhotos(e.target.files); e.target.value = ''; }} /></li></ol>
    <label className="wide">What should they do at the door?<input defaultValue={door.doorNote} maxLength={200} placeholder="Ring once. The bell is slow." onBlur={(e) => { if (e.target.value !== door.doorNote) about({ doorNote: e.target.value.trim() }); }} /></label>
    <p className="acts">{door.steps.length > 0 && <button className="big line" onClick={() => setPreview(true)}>See it as a visitor</button>}{sure ? <><button className="big bad" onClick={() => void store().removeDoor(id).then(() => go('/doors'))}>Delete it and end its links</button><button className="link" onClick={() => setSure(false)}>Keep it</button></> : <button className="link" onClick={() => setSure(true)}>Delete this place</button>}</p></main></div>;
}

function StepCard({ s, i, last, save, remove, up, down, onError }: { s: Step; i: number; last: boolean; save: (e: StepEdit) => void; remove: () => void; up: () => void; down: () => void; onError: (m: string) => void }) {
  const file = useRef<HTMLInputElement>(null), en = WORDS.en.turn;
  return <li><button className="photo" onClick={() => file.current?.click()} aria-label={`Change photo ${i + 1}`}><img src={s.photo} alt="" /><span>New photo</span></button><input ref={file} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) try { save({ photo: await shrink(f), changedAt: new Date().toISOString() }); } catch (x) { onError((x as Error).message); } }} />
    <div><b className="no">{i + 1}</b><label>What will they see?<input defaultValue={s.words} maxLength={140} placeholder="The green pharmacy" onBlur={(e) => { if (e.target.value !== s.words) save({ words: e.target.value.trim() }); }} /></label>
      <fieldset><legend>Then what?</legend>{TURNS.map((t: Turn) => <button type="button" key={t} title={en[t]} aria-label={en[t]} aria-pressed={s.turn === t} onClick={() => save({ turn: t })}><Arrow turn={t} size={26} /></button>)}<output>{en[s.turn]}</output></fieldset>
      <p className="row"><button className="link" disabled={!i} onClick={up}>Move up</button><button className="link" disabled={last} onClick={down}>Move down</button><button className="link" onClick={remove}>Remove</button></p></div></li>;
}
export type { Door };
