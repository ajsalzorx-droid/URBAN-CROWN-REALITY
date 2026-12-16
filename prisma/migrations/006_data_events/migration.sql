-- Every change to listings or enquiries raises that table's version and sends a "data_changed" event.
-- It happens in the database, so no change can be missed, not even one made by hand in psql.
CREATE TABLE data_versions (
  name    text PRIMARY KEY,
  version integer NOT NULL DEFAULT 1
);
INSERT INTO data_versions (name) VALUES ('listings'), ('enquiries');

CREATE FUNCTION announce_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE data_versions SET version = version + 1 WHERE name = TG_TABLE_NAME;
  PERFORM pg_notify('data_changed', TG_TABLE_NAME); -- delivered when the change is committed
  RETURN NULL;
END $$;
CREATE TRIGGER listings_changed AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON listings FOR EACH STATEMENT EXECUTE FUNCTION announce_change();
CREATE TRIGGER enquiries_changed AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON enquiries FOR EACH STATEMENT EXECUTE FUNCTION announce_change();
