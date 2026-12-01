import React from 'react';
import { createRoot } from 'react-dom/client';
import SignOutButton from './SignOutButton';
import { request, signIn, type Session } from './api';
import { StaffHubProvider } from './staffHub/data/StaffHubContext';
import StaffHubPage from './StaffHubPage';
import EmployeePortalPage from './EmployeePortalPage';
import wordmark from './assets/wordmark-black.svg';
import './styles.css';

function App() {
  const [session,setSession] = React.useState<Session|null>(null);
  const [error,setError] = React.useState('');
  const [staffHeaderActions, setStaffHeaderActions] = React.useState<HTMLDivElement | null>(null);
  async function loadSession() {
    try {
      const current = await request<Session>('session/');
      if (!current.authenticated) { signIn(); return; }
      if (!current.manager && location.pathname === '/') { location.replace('/employee/'); return; }
      if (current.manager && location.pathname === '/employee/') { location.replace('/'); return; }
      setSession(current); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Connection failed.'); }
  }
  React.useEffect(() => { void loadSession(); }, []);
  return <>
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-16 max-w-[1480px] items-center justify-between gap-4 px-4 sm:px-8">
        <a href={session && !session.manager ? '/employee/' : '/'} aria-label="CourtNexa home"><img src={wordmark} width="138" height="32" alt="CourtNexa" /></a>
        {session && <div className="flex items-center gap-3 text-sm text-slate-600">
          <span className="hidden sm:inline">{session.name}</span>
          {session.manager ? <SignOutButton/> : <div ref={setStaffHeaderActions}/>}
        </div>}
      </div>
    </header>
    <main className="mx-auto max-w-[1480px] px-4 sm:px-8">
      {error && <div role="alert" className="my-8 rounded-xl bg-red-50 p-4 text-red-800">{error} <button className="font-bold underline" onClick={loadSession}>Try again</button></div>}
      {!session && !error && <p className="my-10 text-slate-500">Checking your session…</p>}
      {session && <StaffHubProvider session={session}>{session.manager ? <StaffHubPage/> : <EmployeePortalPage headerActions={staffHeaderActions}/>}</StaffHubProvider>}
    </main>
  </>;
}
createRoot(document.getElementById('root')!).render(<App/>);
