-- The customer may give another email address for the reply. This is the address of the login that sent the enquiry.
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS account_email text;
