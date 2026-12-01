import React from 'react';
import { createRoot } from 'react-dom/client';
import { LogOut } from 'lucide-react';
import { csrfToken, request, signIn, type Session } from './api';
import { StaffHubProvider } from './staffHub/data/StaffHubContext';
import StaffHubPage from './StaffHubPage';
import wordmark from './assets/wordmark-black.svg';
import './styles.css';

function App() {
  const [session,setSession] = React.useState<Session|null>(null);
  const [error,setError] = React.useState('');
  async function loadSession() {
    try {
      const current = await request<Session>('session/');
      if (!current.authenticated) { signIn(); return; }
      setSession(current); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Connection failed.'); }
  }
  React.useEffect(() => { void loadSession(); }, []);
  return <>
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-16 max-w-[1480px] items-center justify-between gap-4 px-4 sm:px-8">
        <a href="/" aria-label="CourtNexa home"><img src={wordmark} width="138" height="32" alt="CourtNexa" /></a>
        {session && <div className="flex items-center gap-3 text-sm text-slate-600">
          <span className="hidden sm:inline">{session.name}</span>
          <form action="/accounts/logout/" method="post">
            <input type="hidden" name="csrfmiddlewaretoken" value={csrfToken()}/>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 font-semibold hover:bg-slate-100"><LogOut size={15}/> Sign out</button>
          </form>
        </div>}
      </div>
    </header>
    <main className="mx-auto max-w-[1480px] px-4 sm:px-8">
      {error && <div role="alert" className="my-8 rounded-xl bg-red-50 p-4 text-red-800">{error} <button className="font-bold underline" onClick={loadSession}>Try again</button></div>}
      {!session && !error && <p className="my-10 text-slate-500">Checking your session…</p>}
      {session?.manager && <StaffHubProvider session={session}><StaffHubPage/></StaffHubProvider>}
      {session && !session.manager && (
        <section className="mx-auto my-12 max-w-lg rounded-2xl border border-slate-200 bg-white p-6">
          <h1 className="text-xl font-bold">Manager access required</h1>
          <p className="mt-2 text-sm text-slate-600">Staff Hub is available to managers and administrators. Sign out to use another account.</p>
        </section>
      )}
    </main>
  </>;
}
createRoot(document.getElementById('root')!).render(<App/>);