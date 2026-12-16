-- Spaces saved by people who are signed in. Visitors who are not signed in keep theirs in the browser.
CREATE TABLE wishlist_items (
  user_email text NOT NULL CHECK (user_email = lower(user_email)),
  listing_id integer NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_email, listing_id)
);
CREATE INDEX wishlist_items_listing_idx ON wishlist_items (listing_id);
