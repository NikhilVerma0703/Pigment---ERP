-- Formula names are unique from now on, case and extra spaces ignored
-- (name_key), across all formula types.
--
-- A trigger rather than a unique index: until now the same name could be saved
-- again for each production, and those formulas are kept as they are (an index
-- could not be created over them). The trigger refuses any new formula, or any
-- rename, to a name another formula already has. Saves of the same name are
-- serialised by a transaction lock, so two submitted at once cannot both pass.
-- The error is reported like a unique index's (SQLSTATE 23505 on name_key).

CREATE FUNCTION formulas_name_key_unique() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- An edit that keeps the formula's own name is always allowed.
  IF TG_OP = 'UPDATE' AND NEW.name_key = OLD.name_key THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('formulas.name_key'), hashtext(NEW.name_key));
  IF EXISTS (SELECT 1 FROM formulas WHERE name_key = NEW.name_key AND id <> NEW.id) THEN
    RAISE EXCEPTION 'formulas_name_key_unique: the formula name "%" is already used', NEW.name
      USING ERRCODE = 'unique_violation',
            CONSTRAINT = 'formulas_name_key_unique',
            DETAIL = 'Key (name_key)=(' || NEW.name_key || ') already exists.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER formulas_name_key_unique
BEFORE INSERT OR UPDATE OF name_key ON formulas
FOR EACH ROW EXECUTE FUNCTION formulas_name_key_unique();
