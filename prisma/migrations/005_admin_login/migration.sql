-- Limits and emailed codes of the admin login. In the database, so they hold across servers and restarts (Vercel runs several).
CREATE TABLE admin_login_limits (
  key        text PRIMARY KEY,
  count      integer NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE admin_login_codes (
  email      text PRIMARY KEY,
  code_hash  text NOT NULL,
  tries      integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL
);
