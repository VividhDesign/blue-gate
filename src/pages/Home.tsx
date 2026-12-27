import { useState, type FormEvent } from 'react';
import { hasBackend, setTrying, store } from '../lib/store';
import { Arrow, Bar, go } from '../ui';

export function Home() {
  return <div className="home">
    <section className="hero"><img src="sample/4.jpg" alt="A blue gate with the number 27 on its post" /><div>
      <Bar />
      <h1>Directions for the part the map gets wrong</h1>
      <p>Maps bring people to your street. You then spend ten minutes on the phone saying "left after the pharmacy, no, the other left". Take a few photos once, and send a link instead.</p>
      <p className="acts"><a className="big" href="#/w/sample">Walk the sample</a><a className="big line" href="#/doors">Make one for your door</a></p></div></section>
    <section className="how"><h2>What your visitor sees</h2>
      <p>One photo, one turn, one button. There is no app to install and no account to make, and the page speaks eight languages, so it works for a courier, a cousin or a nurse.</p>
      <ol>{([[1, 'left', 'The green pharmacy'], [3, 'right', 'The orange fish'], [4, 'in', 'The blue gate']] as const).map(([n, t, w]) => <li key={n}><img src={`sample/${n}.jpg`} alt="" /><span className="plate"><Arrow turn={t} size={40} /></span><b>{w}</b></li>)}</ol></section>
    <section className="learn"><div><h2>It learns where people get lost</h2><p>When a visitor presses "I can't find it", you see which photo let them down, and what to do about it. Change that one photo, and Blue Gate tells you whether it helped.</p></div>
      <figure><img src="sample/3.jpg" alt="" /><figcaption><b>Step 3 loses people</b><span className="meter"><i style={{ width: '43%' }} /></span>3 of 7 could not find it<span className="meter good"><i style={{ width: '4%' }} /></span>After a new photo, 0 of 5<small>An example, not real visitors</small></figcaption></figure></section>
    <section className="safe"><h2>Your address stays yours</h2><p>Each link is for one visit, a day or a week, and then it stops working. It never shows your name or your address, and you can end it at any time. Photos lose their hidden location before they leave your phone.</p><a className="big" href="#/doors">Make one for your door</a></section>
    <footer><p>Blue Gate is free and open source. The pictures on this page are drawings of a place that does not exist.</p></footer>
  </div>;
}

export function SignIn({ done }: { done: () => void }) {
  const [mode, setMode] = useState<'up' | 'in'>('up'), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget), email = String(f.get('email')), pw = String(f.get('password')); setBusy(true); setError(''); const problem = mode === 'up' ? await store().signUp(email, pw) : await store().signIn(email, pw); setBusy(false); if (problem) setError(problem); else done(); };
  return <div className="page"><Bar /><main className="narrow"><h1>{mode === 'up' ? 'Make an account' : 'Sign in'}</h1><p>Only you need one. Your visitors never do.</p>
    <form onSubmit={submit}><label>Email<input name="email" type="email" autoComplete="email" required /></label><label>Password<input name="password" type="password" minLength={8} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} required /></label>{error && <p className="error" role="alert">{error}</p>}<button className="big" disabled={busy}>{busy ? 'One moment' : mode === 'up' ? 'Make my account' : 'Sign in'}</button></form>
    <p><button className="link" onClick={() => { setMode(mode === 'up' ? 'in' : 'up'); setError(''); }}>{mode === 'up' ? 'I already have an account' : 'I need an account'}</button></p>
    {hasBackend && <p><button className="link" onClick={() => { setTrying(true); done(); go('/doors'); }}>Try it on this phone first, with no account</button></p>}</main></div>;
}
