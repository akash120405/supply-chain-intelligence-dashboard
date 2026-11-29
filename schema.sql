-- Application access must be enforced by authenticated server endpoints.
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY, email text NOT NULL UNIQUE, password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'inspector', 'reviewer', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mines (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  location text,
  mine_type text,
  manager text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS capa_actions (
  id uuid PRIMARY KEY, mine_id uuid, kind text NOT NULL, title text NOT NULL,
  description text NOT NULL, priority text NOT NULL DEFAULT 'Medium',
  status text NOT NULL DEFAULT 'Open', owner text, due_date date,
  created_by uuid, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS rules (
  id text PRIMARY KEY, title text NOT NULL, reference text NOT NULL, source_url text NOT NULL,
  metric text NOT NULL, scope text NOT NULL, operator text NOT NULL CHECK (operator IN ('>=','<=')),
  threshold numeric NOT NULL, unit text NOT NULL, version integer NOT NULL DEFAULT 1,
  active boolean NOT NULL DEFAULT true, reviewed boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS evidence (
  id uuid PRIMARY KEY, metric text NOT NULL, scope text NOT NULL, value numeric NOT NULL,
  unit text NOT NULL, observed_at timestamptz NOT NULL, source text NOT NULL,
  created_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS findings (
  id uuid PRIMARY KEY, evidence_id uuid NOT NULL REFERENCES evidence(id), rule_id text NOT NULL REFERENCES rules(id),
  rule_version integer NOT NULL, outcome text NOT NULL, explanation text NOT NULL,
  state text NOT NULL DEFAULT 'pending_review' CHECK (state IN ('pending_review','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS decisions (
  id uuid PRIMARY KEY, finding_id uuid NOT NULL REFERENCES findings(id), reviewer_id uuid NOT NULL REFERENCES users(id),
  decision text NOT NULL CHECK (decision IN ('approved','rejected')), reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_events (
  id uuid PRIMARY KEY, actor_id uuid REFERENCES users(id), event_type text NOT NULL,
  entity_type text NOT NULL, entity_id text NOT NULL, details jsonb NOT NULL DEFAULT '{}',
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS findings_state_idx ON findings(state, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_events_entity_idx ON audit_events(entity_type, entity_id, occurred_at DESC);

