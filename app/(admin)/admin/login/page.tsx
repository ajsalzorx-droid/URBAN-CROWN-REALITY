import { redirect } from 'next/navigation';
import Link from 'next/link';
import { codeRequired } from '@/lib/admin-code';
import { anyAdmin } from '@/lib/admins';
import { currentAdmin } from '@/lib/auth';
import { LoginForm, LoginToast } from './login-form';

export default async function LoginPage() {
  if (await currentAdmin()) redirect('/admin');
  const ready = await anyAdmin().catch(() => true); // without a database the form says what is wrong
  return (
    <><main className="login-page"><div className="login-card">
      <Link className="brand" href="/"><span className="brand-mark">r</span><span>roomly<span>.</span><small>ADMIN WORKSPACE</small></span></Link>
      <div className="eyebrow">ADMIN LOGIN</div>
      <h1>Sign in to continue</h1>
      <p>{codeRequired() ? 'You need your admin password and a code that we email to you.' : 'Enter your admin email and password.'}</p>
      {!ready && <div className="login-error" role="alert">Admin login is not set up yet. Run “node c.js”.</div>}
      <LoginForm disabled={!ready} />
      <Link className="login-back" href="/">← Back to website</Link>
    </div></main><LoginToast /></>
  );
}
