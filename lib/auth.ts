import { getServerSession, type NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import GoogleProvider, { type GoogleProfile } from 'next-auth/providers/google';
import { redirect } from 'next/navigation';
import { cancelCode, checkCode, codeRequired, issueCode } from './admin-code';
import { checkAdminLogin } from './admin-login';
import { isAdminToken } from './admins';
import { mailReady, sendMail } from './mail';

export const googleReady = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/** Emails a login code. Always throws, because the login is not finished yet; the form reads the message. */
async function sendLoginCode(email: string): Promise<never> {
  const code = await issueCode(email);
  if (!mailReady()) {
    // Only someone who runs the server can read its log, so the second step still protects the panel.
    console.warn(`Email is not set up (SMTP_HOST, SMTP_USER). Admin login code for ${email}: ${code}`);
    throw new Error('CodeLogged');
  }
  try {
    await sendMail(email, 'Your ROOMLY admin login code', `Your login code is ${code}\n\nIt works once, for 10 minutes. Never share it with anyone.\n\nIf you did not try to sign in, someone knows the admin password. Change it now.`);
  } catch (error) {
    console.error('The admin login code could not be emailed', error);
    await cancelCode(email);
    throw new Error('MailFailed');
  }
  throw new Error('CodeSent');
}

/** Reasons the login form may show. Anything else, such as a database error, is logged and not shown. */
const reasons = ['TooManyAttempts', 'TooManyCodes', 'MailFailed', 'CodeSent', 'CodeLogged', 'CodeWrong', 'CodeExpired'];

async function adminLogin(input?: { email?: string; password?: string; code?: string }) {
  const email = await checkAdminLogin(input?.email, input?.password);
  if (!email) return null;
  // Second step. The password is checked again above, so a code alone is worth nothing.
  if (codeRequired()) {
    if (!input?.code) return sendLoginCode(email);
    await checkCode(email, String(input.code));
  }
  return { id: email, email, name: 'Roomly Admin' };
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  providers: [GoogleProvider({
    clientId: process.env.GOOGLE_CLIENT_ID ?? '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
  }), CredentialsProvider({
    id: 'admin',
    name: 'Admin',
    credentials: { email: { type: 'email' }, password: { type: 'password' }, code: { type: 'text' } },
    authorize: input => adminLogin(input).catch((error: unknown) => {
      if (error instanceof Error && reasons.includes(error.message)) throw error;
      console.error('Admin login failed', error);
      throw new Error('Unavailable'); // nobody gets in when the limits cannot be checked
    }),
  })],
  session: { strategy: 'jwt', maxAge: 8 * 60 * 60 },
  pages: { signIn: '/login', error: '/login' },
  callbacks: {
    // Customers use Google, admins use the password form and an emailed code. proxy.ts, currentAdmin() and the upload API check isAdminToken().
    signIn: ({ account, profile }) => account?.provider === 'admin' || (profile as GoogleProfile | undefined)?.email_verified === true,
    jwt: ({ token, account }) => { if (account) token.admin = account.provider === 'admin'; return token; },
    session: ({ session, token }) => ({ ...session, admin: token.admin === true }),
  },
};

/** The signed-in person (customer or admin), or null. Says nothing about admin rights. */
export async function currentUser() {
  const user = (await getServerSession(authOptions))?.user;
  return user?.email ? { email: user.email, name: user.name || user.email } : null;
}

/** The signed-in admin, or null. Every admin action and API must call this itself. */
export async function currentAdmin() {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  return isAdminToken({ admin: session?.admin, email }) ? { email: email as string, name: session?.user?.name || 'Roomly Admin' } : null;
}

export async function requireAdminPage() {
  return (await currentAdmin()) ?? redirect('/admin/login');
}
