-- One row for each login that is still open, customers and admins. Logging out deletes the row, and the cookie stops working.
CREATE TABLE login_sessions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email      text NOT NULL CHECK (email = lower(email)),
  admin      boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX login_sessions_expires_idx ON login_sessions (expires_at);
