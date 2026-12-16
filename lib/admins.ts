// Read on every request, so removing an address takes effect after a restart, not when the session ends.
export function isAdminEmail(email: unknown) {
  if (typeof email !== 'string' || !email) return false;
  const admins = (process.env.ADMIN_EMAILS ?? '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
  return admins.includes(email.toLowerCase());
}

/** Only the admin password login sets admin: true. A Google login never does, even with an admin's address. */
export const isAdminToken = (token: { admin?: unknown; email?: unknown } | null | undefined) => token?.admin === true && isAdminEmail(token.email);
