-- Versioned workspace snapshots. All access is through the authenticated app server.
CREATE SCHEMA IF NOT EXISTS drink;
-- statement-break
CREATE TABLE IF NOT EXISTS drink.workspaces (
  owner_id text PRIMARY KEY,
  revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
  payload jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- statement-break
CREATE TABLE IF NOT EXISTS drink.operations (
  owner_id text NOT NULL REFERENCES drink.workspaces(owner_id),
  operation_id uuid NOT NULL,
  base_revision bigint NOT NULL,
  submitted jsonb NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, operation_id)
);
-- statement-break
CREATE INDEX IF NOT EXISTS operations_owner_created ON drink.operations(owner_id, created_at DESC);
-- statement-break

-- A row lock serializes one account's writes. Receipt and snapshot commit together.
CREATE OR REPLACE FUNCTION drink.save_workspace(p_owner text, p_revision bigint, p_operation uuid, p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE current_row drink.workspaces%ROWTYPE;
DECLARE receipt drink.operations%ROWTYPE;
DECLARE response jsonb;
BEGIN
  IF length(p_owner) = 0 OR p_revision < 0 OR p_payload->>'schema' IS DISTINCT FROM '1' OR p_payload->>'app' IS DISTINCT FROM 'drink' THEN
    RAISE EXCEPTION 'Invalid workspace request';
  END IF;
  INSERT INTO drink.workspaces(owner_id) VALUES(p_owner) ON CONFLICT DO NOTHING;
  SELECT * INTO current_row FROM drink.workspaces WHERE owner_id = p_owner FOR UPDATE;
  SELECT * INTO receipt FROM drink.operations WHERE owner_id = p_owner AND operation_id = p_operation;
  IF FOUND THEN
    IF receipt.base_revision <> p_revision OR receipt.submitted <> p_payload THEN
      RAISE EXCEPTION 'Operation ID reused with a different payload';
    END IF;
    RETURN receipt.result;
  END IF;
  IF current_row.revision = p_revision THEN
    UPDATE drink.workspaces SET payload = p_payload, revision = revision + 1, updated_at = now()
      WHERE owner_id = p_owner RETURNING * INTO current_row;
    response := jsonb_build_object('status', 'applied', 'revision', current_row.revision);
  ELSE
    response := jsonb_build_object('status', 'conflict', 'revision', current_row.revision, 'workspace', current_row.payload);
  END IF;
  INSERT INTO drink.operations(owner_id, operation_id, base_revision, submitted, result)
    VALUES(p_owner, p_operation, p_revision, p_payload, response);
  RETURN response;
END;
$$;
-- statement-break
REVOKE ALL ON SCHEMA drink FROM PUBLIC;
-- statement-break
REVOKE ALL ON ALL TABLES IN SCHEMA drink FROM PUBLIC;
-- statement-break
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA drink FROM PUBLIC;
