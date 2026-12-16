-- A tap on "WhatsApp enquiry" is listed with the other enquiries. The email is empty when the visitor is not logged in.
ALTER TABLE enquiries DROP CONSTRAINT enquiries_kind_check;
ALTER TABLE enquiries ADD CONSTRAINT enquiries_kind_check CHECK (kind IN ('enquiry', 'viewing', 'whatsapp'));
