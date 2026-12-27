import { useRef, useState } from 'react';
import { shrink } from '../lib/photo';
import { SAMPLE } from '../lib/sample';
import { hasBackend, setTrying, store, trying } from '../lib/store';
import { TURNS, type Door, type Step, type Turn } from '../lib/types';
import { WORDS } from '../lib/words';
import { Arrow, Bar, go, useLoad } from '../ui';
import { Walk } from './Walk';

const asData = async (url: string) => shrink(await (await fetch(url)).blob());

export function Doors({ signedOut }: { signedOut: () => void }) {
  const { data, error } = useLoad(() => store().doors(), []), [busy, setBusy] = useState(false);
  const add = async (name: string) => { const id = crypto.randomUUID(); await store().saveDoor({ id, name, startNote: '', doorNote: '' }); go('/door/' + id); };
  const addSample = async () => { setBusy(true); const id = crypto.randomUUID(), s = store(); await s.saveDoor({ id, name: 'Sample: the yellow door', startNote: SAMPLE.startNote, doorNote: SAMPLE.doorNote }); for (const [i, st] of SAMPLE.steps.entries()) await s.saveStep(id, { ...st, id: crypto.randomUUID(), photo: await asData(st.photo), changedAt: new Date().toISOString() }, i); go('/door/' + id); };
  return <div className="page"><Bar>{trying() ? hasBackend && <button className="link" onClick={() => { setTrying(false); signedOut(); }}>Use an account</button> : <button className="link" onClick={async () => { await store().signOut(); signedOut(); }}>Sign out</button>}</Bar>
    {trying() && <p className="notice">You are trying Blue Gate on this device. Doors and links stay here and open only in this browser.</p>}
    <main><h1>Your doors</h1>{error && <p className="error" role="alert">{error}</p>}
      <ul className="doors">{data?.map((d) => <li key={d.id}><a href={'#/door/' + d.id}>{d.steps.at(-1) ? <img src={d.steps.at(-1)!.photo} alt="" /> : <span className="blank" />}<b>{d.name}</b><small>{d.steps.length ? `${d.steps.length} photos` : 'No photos yet'}</small></a></li>)}</ul>
      {data && <><form className="inline" onSubmit={(e) => { e.preventDefault(); const n = String(new FormData(e.currentTarget).get('name')).trim(); if (n) void add(n); }}><label>Name a place<input name="name" maxLength={80} placeholder="Home, the clinic, Nani's flat" required /></label><button className="big">Add it</button></form>
        {!data.length && <p>Only looking? <button className="link" disabled={busy} onClick={() => void addSample()}>{busy ? 'Copying the sample' : 'Start from the sample walk'}</button></p>}</>}</main></div>;
}

export function Editor({ id }: { id: string }) {
  const { data: door, error, reload } = useLoad(() => store().door(id), [id]), [problem, setProblem] = useState(''), [preview, setPreview] = useState(false), [sure, setSure] = useState(false), pick = useRef<HTMLInputElement>(null);
  const safe = async (fn: () => Promise<unknown>) => { setProblem(''); try { await fn(); reload(); } catch (e) { setProblem((e as Error).message); } };
  if (door === undefined) return <div className="page"><Bar back="/doors" /><main><p>{error || 'Opening'}</p></main></div>;
  if (!door) return <div className="page"><Bar back="/doors" /><main><h1>This place is gone</h1><p>It may have been deleted, or it belongs to another account.</p></main></div>;
  if (preview) return <><Walk secret="preview" preview={{ ...door, key: null, stepNo: 0 }} /><button className="close" onClick={() => setPreview(false)}>Close preview</button></>;
  const addPhotos = (files: FileList | null) => safe(async () => { let pos = door.steps.length; for (const f of [...(files ?? [])].slice(0, 30 - pos)) await store().saveStep(id, { id: crypto.randomUUID(), turn: 'ahead', words: '', photo: await shrink(f), changedAt: new Date().toISOString() }, pos++); });
  const swap = (i: number, j: number) => safe(async () => { const a = door.steps[i], b = door.steps[j]; await store().saveStep(id, a, j); await store().saveStep(id, b, i); });
  return <div className="page"><Bar back="/doors"><a className="big small" href={'#/share/' + id} aria-disabled={!door.steps.length}>Send a link</a></Bar><main>
    <input className="title" aria-label="Name" defaultValue={door.name} maxLength={80} onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== door.name) void safe(() => store().saveDoor({ ...door, name })); }} />
    {(problem || error) && <p className="error" role="alert">{problem || error}</p>}
    <label className="wide">Where should they start?<input defaultValue={door.startNote} maxLength={200} placeholder="Get down at the bus stop and look for a green pharmacy." onBlur={(e) => { if (e.target.value !== door.startNote) void safe(() => store().saveDoor({ ...door, startNote: e.target.value.trim() })); }} /></label>
    <ol className="steps">{door.steps.map((s, i) => <StepCard key={s.id} s={s} i={i} last={i === door.steps.length - 1} save={(n) => safe(() => store().saveStep(id, n, i))} remove={() => safe(async () => { await store().removeStep(s.id); for (let j = i + 1; j < door.steps.length; j++) await store().saveStep(id, door.steps[j], j - 1); })} up={() => swap(i, i - 1)} down={() => swap(i, i + 1)} onError={setProblem} />)}
      <li className="add"><button onClick={() => pick.current?.click()}><svg width="44" height="44" viewBox="0 0 44 44"><path d="M22 8v28M8 22h28" /></svg>{door.steps.length ? 'Add the next photo' : 'Add your first photo'}</button><p>Walk the way yourself. At each place where someone could go wrong, take one photo of what they should look for.</p><input ref={pick} type="file" accept="image/*" multiple hidden onChange={(e) => { void addPhotos(e.target.files); e.target.value = ''; }} /></li></ol>
    <label className="wide">What should they do at the door?<input defaultValue={door.doorNote} maxLength={200} placeholder="Ring once. The bell is slow." onBlur={(e) => { if (e.target.value !== door.doorNote) void safe(() => store().saveDoor({ ...door, doorNote: e.target.value.trim() })); }} /></label>
    <p className="acts">{door.steps.length > 0 && <button className="big line" onClick={() => setPreview(true)}>See it as a visitor</button>}{sure ? <><button className="big bad" onClick={() => void store().removeDoor(id).then(() => go('/doors'))}>Delete it and end its links</button><button className="link" onClick={() => setSure(false)}>Keep it</button></> : <button className="link" onClick={() => setSure(true)}>Delete this place</button>}</p></main></div>;
}

function StepCard({ s, i, last, save, remove, up, down, onError }: { s: Step; i: number; last: boolean; save: (s: Step) => void; remove: () => void; up: () => void; down: () => void; onError: (m: string) => void }) {
  const file = useRef<HTMLInputElement>(null), en = WORDS.en.turn;
  return <li><button className="photo" onClick={() => file.current?.click()} aria-label={`Change photo ${i + 1}`}><img src={s.photo} alt="" /><span>New photo</span></button><input ref={file} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) try { save({ ...s, photo: await shrink(f), changedAt: new Date().toISOString() }); } catch (x) { onError((x as Error).message); } }} />
    <div><b className="no">{i + 1}</b><label>What will they see?<input defaultValue={s.words} maxLength={140} placeholder="The green pharmacy" onBlur={(e) => { if (e.target.value !== s.words) save({ ...s, words: e.target.value.trim() }); }} /></label>
      <fieldset><legend>Then what?</legend>{TURNS.map((t: Turn) => <button type="button" key={t} title={en[t]} aria-label={en[t]} aria-pressed={s.turn === t} onClick={() => save({ ...s, turn: t })}><Arrow turn={t} size={26} /></button>)}<output>{en[s.turn]}</output></fieldset>
      <p className="row"><button className="link" disabled={!i} onClick={up}>Move up</button><button className="link" disabled={last} onClick={down}>Move down</button><button className="link" onClick={remove}>Remove</button></p></div></li>;
}
export type { Door };
