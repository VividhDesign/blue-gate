import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { store, trying } from './lib/store';
import { Doors, Editor } from './pages/Doors';
import { Home, SignIn } from './pages/Home';
import { Share } from './pages/Share';
import { Walk } from './pages/Walk';
import './styles.css';

const route = () => location.hash.replace(/^#\/?/, '').split('/');
const WAS_IN = 'blue-gate:in';   // someone signed in here before, so show their doors while the check runs
function App() {
  const [[page, arg], setRoute] = useState(route), [inside, setInside] = useState<boolean | null>(() => (localStorage.getItem(WAS_IN) ? true : null)), [n, again] = useState(0);
  useEffect(() => { const f = () => { setRoute(route()); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const owner = ['doors', 'door', 'share'].includes(page);
  useEffect(() => { if (owner) void store().user().then((u) => { if (u && !trying()) localStorage.setItem(WAS_IN, '1'); else localStorage.removeItem(WAS_IN); setInside(!!u); }).catch(() => setInside(!!localStorage.getItem(WAS_IN))); }, [owner, n]);
  if (page === 'w' && arg) return <Walk key={arg} secret={arg} />;
  if (!owner) return <Home />;
  if (inside === null) return <div className="page"><main><p>Opening</p></main></div>;
  if (!inside && !trying()) return <SignIn done={() => { setInside(null); again((x) => x + 1); }} />;
  if (page === 'door' && arg) return <Editor key={arg} id={arg} />;
  if (page === 'share' && arg) return <Share key={arg} id={arg} />;
  return <Doors key={n} signedOut={() => { setInside(null); again((x) => x + 1); }} />;
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
