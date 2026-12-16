-- Admins mark a property as booked; the website shows it.
ALTER TABLE listings ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'Available'
  CONSTRAINT listings_status_check CHECK (status IN ('Available', 'Booked', 'Not available'));

-- Enquiries can be cancelled.
ALTER TABLE enquiries DROP CONSTRAINT enquiries_status_check;
ALTER TABLE enquiries ADD CONSTRAINT enquiries_status_check CHECK (status IN ('New', 'Contacted', 'Viewing arranged', 'Closed', 'Cancelled'));
