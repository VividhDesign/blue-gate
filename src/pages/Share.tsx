import { useState } from 'react';
import { advice, arrivedShare, fixed, report, worst } from '../lib/insight';
import { linkFor, store } from '../lib/store';
import type { Pass, Step, Visit } from '../lib/types';
import { WORDS } from '../lib/words';
import { ago, Bar, useLoad } from '../ui';

const FOR = [{ label: 'One visit, today', hours: 24, max: 1 }, { label: 'Anyone, for a day', hours: 24, max: null }, { label: 'Anyone, for a week', hours: 168, max: null }] as const;

export function Share({ id }: { id: string }) {
  const { data: door } = useLoad('door:' + id, () => store().door(id), [id]), { data: passes, reload } = useLoad('passes:' + id, () => store().passes(id), [id], 5000), { data: log } = useLoad('visits:' + id, () => store().visits(id), [id], 3000);
  const [link, setLink] = useState(''), [note, setNote] = useState('');
  if (!door) return <div className="page"><Bar back="/doors" /><main><p>Opening</p></main></div>;
  const reports = log ? report(door.steps, log.marks) : [], bad = worst(reports), good = reports.filter(fixed), active = (passes ?? []).filter((p) => !p.closed && p.expiresAt > new Date().toISOString()), share = log && arrivedShare(log.visits);
  const make = async (f: HTMLFormElement) => { const d = new FormData(f), k = FOR[Number(d.get('for'))]; setNote(''); try { const s = await store().makePass({ doorId: id, label: String(d.get('label')).trim(), hours: k.hours, maxVisits: k.max }); setLink(linkFor(s)); f.reset(); reload(); } catch (e) { setNote((e as Error).message); } };
  const send = async () => { const text = 'Here is how to find my door:'; if (navigator.share) try { await navigator.share({ text, url: link }); return; } catch { /* they closed it */ } await copy(); };
  const copy = async () => { try { await navigator.clipboard.writeText(link); setNote('Copied. Paste it in a message.'); } catch { setNote('Press and hold the link to copy it.'); } };
  return <div className="page"><Bar back={'/door/' + id} /><main className="share"><h1>{door.name}</h1>
    <section><h2>Send a link</h2><form onSubmit={(e) => { e.preventDefault(); void make(e.currentTarget); }}><label>Who is it for? Only you see this.<input name="label" maxLength={60} placeholder="Courier, Friday" /></label><fieldset className="choice"><legend>How long should it work?</legend>{FOR.map((f, i) => <label key={f.label}><input type="radio" name="for" value={i} defaultChecked={!i} />{f.label}</label>)}</fieldset><button className="big">Make the link</button></form>
      {link && <div className="made"><a href={link} target="_blank" rel="noreferrer">{link}</a><p className="acts"><button className="big" onClick={() => void send()}>Send it</button><button className="big line" onClick={() => void copy()}>Copy</button></p><small>Send it now. For safety it is shown only once.</small></div>}{note && <p role="status">{note}</p>}
      {active.length > 0 && <ul className="passes">{active.map((p) => <PassRow key={p.id} p={p} end={() => void store().closePass(p.id).then(reload)} />)}</ul>}</section>
    <section><h2>On their way</h2>{log?.visits.length ? <ul className="visits">{log.visits.slice(0, 8).map((v) => <VisitRow key={v.id} v={v} steps={door.steps} />)}</ul> : <p>When someone opens your link, you will see here which photo they have reached.</p>}{share && share.all > 2 && <p>{share.done} of {share.all} visits ended at your door.</p>}</section>
    {log && log.visits.length > 0 && <section><h2>Where people get lost</h2>
      {bad ? <figure className="bad"><img src={bad.step.photo} alt="" /><figcaption><b>Photo {bad.no} loses people: {bad.stuck} of {bad.people}</b><p>{advice(bad)}</p><a className="big small" href={'#/door/' + id}>Change photo {bad.no}</a></figcaption></figure> : <p>Nobody is getting lost at the moment.</p>}
      {good.map((r) => <p className="good" key={r.step.id}><b>Photo {r.no} is better now.</b> Before the change {r.before!.stuck} of {r.before!.people} got lost there. Since then, {r.stuck} of {r.people}.</p>)}
      <table><thead><tr><th>Photo</th><th>Got lost</th><th>Usual time</th></tr></thead><tbody>{reports.map((r) => <tr key={r.step.id}><td><img src={r.step.photo} alt="" />{r.no}. {r.step.words || WORDS.en.turn[r.step.turn]}</td><td>{r.people ? <><span className="meter"><i style={{ width: `${(100 * r.stuck) / r.people}%` }} /></span>{r.stuck} of {r.people}</> : 'No one yet'}</td><td>{r.medianSec === null ? '' : r.medianSec < 90 ? `${Math.round(r.medianSec)} s` : `${Math.round(r.medianSec / 60)} min`}</td></tr>)}</tbody></table></section>}
  </main></div>;
}
const PassRow = ({ p, end }: { p: Pass; end: () => void }) => <li><b>{p.label || 'A link'}</b><small>{p.maxVisits ? `${p.opened} of ${p.maxVisits} used` : `opened ${p.opened} times`}, ends {new Date(p.expiresAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</small><button className="link" onClick={end}>End it</button></li>;
function VisitRow({ v, steps }: { v: Visit; steps: Step[] }) {
  const at = steps[Math.min(v.stepNo, steps.length - 1)], text = v.state === 'arrived' ? 'At your door' : v.state === 'stuck' ? `Can't find photo ${v.stepNo + 1}` : `Looking for photo ${v.stepNo + 1}`;
  return <li className={v.state}>{at && <img src={at.photo} alt="" />}<div><b>{v.label || 'Someone'}</b><span>{text}</span><span className="trail">{steps.map((s, i) => <i key={s.id} className={i < v.stepNo ? 'past' : i === v.stepNo ? 'now' : ''} />)}</span><small>{ago(v.lastAt)}, reading in {WORDS[v.lang]?.name ?? v.lang}</small></div></li>;
}
