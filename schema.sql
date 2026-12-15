CREATE SCHEMA IF NOT EXISTS jsv_private;
REVOKE ALL ON SCHEMA jsv_private FROM PUBLIC;
CREATE TABLE IF NOT EXISTS jsv_private.requests(
 store text NOT NULL, mode text NOT NULL, id uuid NOT NULL, fingerprint text NOT NULL,
 ref uuid NOT NULL UNIQUE, payload text, created_at timestamptz NOT NULL DEFAULT now(),
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','claimed','sending','submitted','review','expired')),
 lease uuid, deadline timestamptz, submitted_at timestamptz,
 PRIMARY KEY(store,mode,id)
);
REVOKE ALL ON jsv_private.requests FROM PUBLIC;
CREATE INDEX IF NOT EXISTS jsv_queue ON jsv_private.requests(store,mode,state,created_at);
