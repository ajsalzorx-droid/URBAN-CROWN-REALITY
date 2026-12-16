CREATE TABLE listings (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sample      boolean NOT NULL DEFAULT false,
  title       text NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  area        text NOT NULL,
  type        text NOT NULL,
  category    text NOT NULL,
  price       integer NOT NULL CHECK (price > 0),
  period      text NOT NULL CHECK (period IN ('Monthly', 'Weekly')),
  deposit     integer NOT NULL DEFAULT 0 CHECK (deposit >= 0),
  bills       boolean NOT NULL DEFAULT false,
  metro       boolean NOT NULL DEFAULT false,
  ready       boolean NOT NULL DEFAULT false,
  verified    boolean NOT NULL DEFAULT false,
  featured    boolean NOT NULL DEFAULT false,
  available   integer NOT NULL DEFAULT 1 CHECK (available >= 0),
  facilities  text[] NOT NULL DEFAULT '{}',
  rating      real,
  image_url   text,
  description text NOT NULL,
  created_by  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX listings_search_idx ON listings (area, type, category, price);

CREATE TABLE enquiries (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id     integer REFERENCES listings (id) ON DELETE SET NULL,
  -- Copied from the listing so the enquiry still reads correctly if the listing is deleted.
  property_title text NOT NULL,
  area           text NOT NULL,
  kind           text NOT NULL CHECK (kind IN ('enquiry', 'viewing')),
  status         text NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Contacted', 'Viewing arranged', 'Closed')),
  name           text NOT NULL,
  email          text NOT NULL,
  phone          text NOT NULL DEFAULT '',
  message        text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX enquiries_created_idx ON enquiries (created_at DESC);
CREATE INDEX enquiries_email_idx ON enquiries (email, created_at);
