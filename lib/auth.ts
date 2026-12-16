import { getServerSession, type NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import GoogleProvider, { type GoogleProfile } from 'next-auth/providers/google';
import { redirect } from 'next/navigation';
import { cancelCode, checkCode, codeRequired, issueCode } from './admin-code';
import { checkAdminLogin } from './admin-login';
import { isAdminToken } from './admins';
import { mailReady, sendMail } from './mail';
import { ADMIN_COOKIE, endSession, SECURE_COOKIES, SESSION_SECONDS, sessionOpen, startSession } from './sessions';
import { saveUser } from './users';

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

/** What both logins share. Each has its own cookie, so an admin is not a customer on the website, and one login never replaces the other. */
const shared = (admin: boolean) => ({
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: 'jwt', maxAge: SESSION_SECONDS },
  callbacks: {
    async jwt({ token, account }) {
      if (account) { // only at login
        if (!admin) await saveUser(String(token.email), token.name || String(token.email));
        token.admin = admin;
        token.sid = await startSession(String(token.email), admin); // without its row nobody gets in
      }
      return token;
    },
    // The cookie alone is not enough: its row must still be in login_sessions. Logging out deletes that row.
    session: async ({ session, token }) => ((token.admin === true) === admin && await sessionOpen(token) ? { ...session, admin } : { expires: session.expires }),
  },
  events: { signOut: ({ token }) => endSession(token?.sid) },
}) satisfies Partial<NextAuthOptions>;

/** Customers: Google only. */
const customer = shared(false);
export const authOptions: NextAuthOptions = {
  ...customer,
  providers: [GoogleProvider({
    clientId: process.env.GOOGLE_CLIENT_ID ?? '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
  })],
  pages: { signIn: '/login', error: '/login' },
  callbacks: { ...customer.callbacks, signIn: ({ profile }) => (profile as GoogleProfile | undefined)?.email_verified === true },
};

/** Admins: the password form and an emailed code. proxy.ts, currentAdmin() and the upload API check isAdminToken(). */
export const adminAuthOptions: NextAuthOptions = {
  ...shared(true),
  providers: [CredentialsProvider({
    id: 'admin',
    name: 'Admin',
    credentials: { email: { type: 'email' }, password: { type: 'password' }, code: { type: 'text' } },
    authorize: input => adminLogin(input).catch((error: unknown) => {
      if (error instanceof Error && reasons.includes(error.message)) throw error;
      console.error('Admin login failed', error);
      throw new Error('Unavailable'); // nobody gets in when the limits cannot be checked
    }),
  })],
  pages: { signIn: '/admin/login', error: '/admin/login' },
  cookies: { sessionToken: { name: ADMIN_COOKIE, options: { httpOnly: true, sameSite: 'lax', path: '/', secure: SECURE_COOKIES } } },
};

/** The customer who is logged in on the website, or null. An admin login does not count. */
export async function currentUser() {
  const user = (await getServerSession(authOptions))?.user;
  return user?.email ? { email: user.email, name: user.name || user.email } : null;
}

/** The signed-in admin, or null. Every admin action and API must call this itself. */
export async function currentAdmin() {
  const session = await getServerSession(adminAuthOptions);
  const email = session?.user?.email;
  return await isAdminToken({ admin: session?.admin, email }) ? { email: email as string, name: session?.user?.name || 'Roomly Admin' } : null;
}

export async function requireAdminPage() {
  return (await currentAdmin()) ?? redirect('/admin/login');
}
