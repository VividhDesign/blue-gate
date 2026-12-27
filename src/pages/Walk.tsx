import { useEffect, useMemo, useRef, useState } from 'react';
import { SAMPLE } from '../lib/sample';
import { walkStore } from '../lib/store';
import type { MarkKind, Step, Walk as WalkData, WalkProblem } from '../lib/types';
import { guessLang, WORDS } from '../lib/words';
import { Arrow } from '../ui';

type Opened = Omit<WalkData, 'key'> & { key: string | null };

/** What a visitor sees: one photo, one turn, two buttons. Everything is loaded at the start, so it goes on working without signal. */
export function Walk({ secret, preview }: { secret: string; preview?: Opened }) {
  const [lang, setLang] = useState(guessLang), [walk, setWalk] = useState<Opened | WalkProblem | null>(preview ?? null), [begun, setBegun] = useState(false);
  const [no, setNo] = useState(0), [lost, setLost] = useState(false), since = useRef(Date.now()), w = WORDS[lang], sample = secret === 'sample', st = useMemo(() => walkStore(secret), [secret]);

  const load = async () => {
    if (preview) return; if (sample) return setWalk({ ...SAMPLE, key: null, stepNo: 0 });
    const r = await st.openWalk(secret.replace(/^t\./, ''), lang).catch(() => 'offline' as const); setWalk(r); if (typeof r === 'object' && r.stepNo > 0) { setNo(r.stepNo); setBegun(true); }
  };
  useEffect(() => { void load(); return () => speechSynthesis?.cancel(); }, [secret]); // eslint-disable-line
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = w.dir ?? 'ltr'; return () => { document.documentElement.lang = 'en'; document.documentElement.dir = 'ltr'; }; }, [lang, w.dir]);

  if (walk === null) return <main className="walk note wait" aria-busy="true"><Arrow turn="ahead" size={72} /></main>;
  if (typeof walk === 'string') return <main className="walk note"><p>{w[walk]}</p>{walk === 'offline' && <button className="big" onClick={() => void load()}>{w.begin}</button>}</main>;
  const steps = walk.steps, step: Step | undefined = steps[no], tell = (kind: MarkKind, next: number) => { if (walk.key && step) void st.mark(walk.key, step.id, kind, Date.now() - since.current, next).catch(() => undefined); };
  const move = (to: number) => { setNo(to); setLost(false); since.current = Date.now(); window.scrollTo(0, 0); };
  const say = (text: string) => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = w.speech; u.rate = 0.95; speechSynthesis.speak(u); };
  const pick = <select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value)}>{Object.entries(WORDS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select>;

  if (!begun) return <main className="walk start"><img src={steps[0]?.photo} alt="" /><div className="card">{pick}<h1 dir="auto">{walk.startNote || w.at}</h1><button className="big" onClick={() => { setBegun(true); since.current = Date.now(); }}>{w.begin}</button></div>{steps.map((s) => <link key={s.id} rel="preload" as="image" href={s.photo} />)}</main>;
  if (!step) return <main className="walk done"><img src={steps[steps.length - 1]?.photo} alt="" /><div className="card"><span className="plate"><Arrow turn="stop" size={54} /></span><h1>{w.here}</h1>{walk.doorNote && <p dir="auto">{walk.doorNote}</p>}{(sample || preview) && <a className="big" href={preview ? '#/doors' : '#/'}>{preview ? 'Close preview' : 'Make one for your own door'}</a>}</div></main>;

  return <main className={lost ? 'walk lost' : 'walk'}>
    <img key={step.id} src={step.photo} alt={step.words} />
    <div className="progress" role="progressbar" aria-valuenow={no + 1} aria-valuemin={1} aria-valuemax={steps.length}>{steps.map((s, i) => <i key={s.id} className={i < no ? 'past' : i === no ? 'now' : ''} />)}</div>
    <div className="tools">{pick}{'speechSynthesis' in window && <button onClick={() => say(`${w.at}: ${step.words} ${w.turn[step.turn]}.`)}>{w.read}</button>}</div>
    <div className="card">
      {lost ? <><p className="at">{w.help}</p><h1 className="own" dir="auto">{step.words}</h1>{walk.key && <p className="told">{w.told}</p>}
        <button className="big" onClick={() => { tell('seen', no + 1); move(no + 1); }}>{w.again}</button>
        <div className="row">{no > 0 && <button onClick={() => { tell('back', no - 1); move(no - 1); }}>{w.back}</button>}<button onClick={() => { tell('different', no); setLost(false); }}>{w.different}</button></div></>
        : <><p className="at">{w.at}</p><p className="own" dir="auto">{step.words}</p><h1><span className="plate"><Arrow turn={step.turn} size={58} /></span>{w.turn[step.turn]}</h1>
          <button className="big" onClick={() => { tell('seen', no + 1); move(no + 1); }}>{w.see}</button><button className="quiet" onClick={() => { tell('stuck', no); setLost(true); }}>{w.cant}</button></>}
    </div>
  </main>;
}
