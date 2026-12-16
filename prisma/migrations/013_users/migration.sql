-- Customers, one row for each Google account that has logged in. Admins are in their own table, "admins".
CREATE TABLE users (
  email         text PRIMARY KEY CHECK (email = lower(email)),
  name          text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz NOT NULL DEFAULT now()
);
