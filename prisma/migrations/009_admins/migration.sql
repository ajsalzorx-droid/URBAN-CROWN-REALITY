-- People who may open the admin panel. Only a salted hash of each password is kept, never the password.
-- Nobody is added here, because this file is public to everyone with the code: run "node c.js".
CREATE TABLE admins (
  email         text PRIMARY KEY CHECK (email = lower(email) AND email LIKE '%_@_%'),
  password_hash text NOT NULL CHECK (password_hash ~ '^[0-9a-f]{32}:[0-9a-f]{64}$'),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
