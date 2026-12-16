'use client';
import { useState, type FormEvent } from 'react';
import { adminSignIn } from '@/components/admin-auth';
import { leaveNote, useFlash } from '@/components/flash';
import { useToast } from '@/components/toast';

const messages: Record<string, string> = {
  CredentialsSignin: 'The email or password is not correct.',
  TooManyAttempts: 'Too many wrong attempts. Wait 15 minutes and try again.',
  TooManyCodes: 'Too many codes were requested. Wait 15 minutes and try again.',
  MailFailed: 'The code could not be emailed. Check the SMTP settings in .env, or try again.',
  CodeWrong: 'That code is not correct.',
  CodeExpired: 'That code no longer works. Request a new one.',
};
const unknownError = 'Sign-in did not finish. Please try again.';
// The server answers with one of these when the password was right and a code is needed.
const codeNotes: Record<string, string> = {
  CodeSent: 'We emailed you a 6-digit code. It works for 10 minutes. Check the spam folder too.',
  CodeLogged: 'Email is not set up yet, so the code was written to the server log. Vercel: the Logs tab. Docker: docker compose logs web',
};

/** Shows a turning ring from the click until the answer, or until the next page opens. */
function SubmitButton({ busy, busyText, disabled, children }: { busy: boolean; busyText: string; disabled?: boolean; children: string }) {
  return <button className={busy ? 'busy' : undefined} disabled={disabled || busy} aria-busy={busy}>{busy ? <><span className="spinner" aria-hidden="true" />{busyText}</> : children}</button>;
}

/** "You are logged out". Outside the login card, whose animation would otherwise move it. */
export function LoginToast() {
  const { toast, element } = useToast();
  useFlash(toast);
  return element;
}

type Account = { email: string; password: string };

export function LoginForm({ disabled }: { disabled: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [account, setAccount] = useState<Account | null>(null); // set while a code is being asked for
  const [note, setNote] = useState('');

  async function send(details: Account, code?: string) {
    setBusy(true); setError('');
    const result = await adminSignIn({ ...details, ...(code ? { code } : {}) }).catch(() => undefined);
    if (result?.ok) { leaveNote('login'); return window.location.assign('/admin'); }
    const reason = result?.error ?? '';
    if (codeNotes[reason]) { setAccount(details); setNote(codeNotes[reason]); }
    else setError(messages[reason] ?? unknownError);
    setBusy(false);
  }
  function submitPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void send({ email: String(form.get('email')), password: String(form.get('password')) });
  }
  function submitCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (account) void send(account, String(new FormData(e.currentTarget).get('code')));
  }
  function restart() { setAccount(null); setNote(''); setError(''); }

  const problem = error && <div className="login-error" role="alert">{error}</div>;
  if (account) return <form className="login-form" key="code" method="post" onSubmit={submitCode}>
    <p role="status">{note}</p>
    {problem}
    <label>6-digit code<input className="login-code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="\s*(\d\s*){6}" title="The 6 digits from the email" required maxLength={12} autoFocus /></label>
    <SubmitButton busy={busy} busyText="Checking the code…">Verify and sign in</SubmitButton>
    <div className="login-more"><button type="button" disabled={busy} onClick={() => void send(account)}>Send a new code</button><button type="button" disabled={busy} onClick={restart}>Use another account</button></div>
  </form>;
  // method="post" keeps the password out of the address bar if the form is sent before the page is ready.
  return <form className="login-form" key="password" method="post" onSubmit={submitPassword}>
    {problem}
    <label>Email<input name="email" type="email" autoComplete="username" required maxLength={200} disabled={disabled} /></label>
    <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={200} disabled={disabled} /></label>
    <SubmitButton busy={busy} busyText="Signing in…" disabled={disabled}>Continue</SubmitButton>
  </form>;
}
