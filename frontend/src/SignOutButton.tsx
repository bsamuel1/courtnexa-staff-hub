import { LogOut } from 'lucide-react';
import { csrfToken } from './api';

export default function SignOutButton({className = ''}: {className?: string}) {
  return (
    <form action="/accounts/logout/" method="post">
      <input type="hidden" name="csrfmiddlewaretoken" value={csrfToken()}/>
      <button type="submit" className={'inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold hover:bg-slate-100 ' + className}>
        <LogOut aria-hidden="true" size={15}/> Sign out
      </button>
    </form>
  );
}
