// The admin login. Customers use app/api/auth, with another cookie.
import NextAuth from 'next-auth';
import { adminAuthOptions } from '@/lib/auth';

const handler = NextAuth(adminAuthOptions);
export { handler as GET, handler as POST };
