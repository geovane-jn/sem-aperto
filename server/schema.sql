CREATE TABLE IF NOT EXISTS schema_migrations (
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS accounts (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password text,
  google text UNIQUE,
  CHECK (password IS NOT NULL OR google IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS sessions (
  digest text PRIMARY KEY,
  user_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  until timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);

CREATE TABLE IF NOT EXISTS email_tokens (
  digest text PRIMARY KEY,
  email text NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('register', 'reset')),
  name text,
  until timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS email_tokens_email_idx ON email_tokens (email, purpose);

CREATE TABLE IF NOT EXISTS oauth_flows (
  digest text PRIMARY KEY,
  verifier text NOT NULL,
  native_challenge text,
  until timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_tickets (
  digest text PRIMARY KEY,
  user_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  challenge text NOT NULL,
  creating boolean NOT NULL,
  until timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS request_limits (
  name text PRIMARY KEY,
  count integer NOT NULL,
  until timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS job_leases (
  name text PRIMARY KEY,
  owner text NOT NULL,
  until timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint text PRIMARY KEY,
  user_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  subscription jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS sent_push (
  endpoint text NOT NULL REFERENCES push_subscriptions(endpoint) ON DELETE CASCADE,
  tag text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (endpoint, tag)
);

CREATE TABLE IF NOT EXISTS households (
  id text PRIMARY KEY,
  singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  owner_id text NOT NULL REFERENCES accounts(id),
  mode text NOT NULL CHECK (mode IN ('shared', 'split')),
  pending_mode text CHECK (pending_mode IS NULL OR (pending_mode = 'shared' AND mode = 'split')),
  invite text,
  invite_until bigint,
  CHECK ((invite IS NULL) = (invite_until IS NULL))
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id text PRIMARY KEY REFERENCES accounts(id),
  household_id text REFERENCES households(id) ON DELETE SET NULL,
  name text NOT NULL,
  onboarding boolean NOT NULL,
  sort_order bigint GENERATED ALWAYS AS IDENTITY
);
CREATE INDEX IF NOT EXISTS profiles_household_idx ON profiles (household_id);

CREATE TABLE IF NOT EXISTS bank_connections (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES profiles(user_id),
  handle text NOT NULL UNIQUE,
  title text NOT NULL,
  secret text NOT NULL,
  last_sync timestamptz,
  sort_order bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE (id, owner_id)
);

CREATE TABLE IF NOT EXISTS transactions (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES profiles(user_id),
  bank_connection_id text,
  title text NOT NULL,
  amount numeric(18, 2) NOT NULL CHECK (amount <> 0),
  occurred_on date NOT NULL,
  category text NOT NULL,
  shared boolean NOT NULL,
  source text NOT NULL CHECK (source IN ('manual', 'file', 'bank')),
  installment_current smallint,
  installment_total smallint,
  sort_order bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE (id, owner_id),
  FOREIGN KEY (bank_connection_id, owner_id) REFERENCES bank_connections(id, owner_id) ON DELETE SET NULL (bank_connection_id),
  CHECK (bank_connection_id IS NULL OR source = 'bank'),
  CHECK ((installment_current IS NULL AND installment_total IS NULL) OR
    (installment_current IS NOT NULL AND installment_total IS NOT NULL AND installment_current BETWEEN 1 AND installment_total AND installment_total <= 60))
);
CREATE INDEX IF NOT EXISTS transactions_owner_date_idx ON transactions (owner_id, occurred_on DESC);
CREATE INDEX IF NOT EXISTS transactions_connection_idx ON transactions (bank_connection_id) WHERE bank_connection_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS transaction_sources (
  owner_id text NOT NULL,
  source text NOT NULL CHECK (source IN ('file', 'bank')),
  external_id text NOT NULL CHECK (external_id <> ''),
  transaction_id text NOT NULL,
  is_primary boolean NOT NULL,
  sort_order bigint GENERATED ALWAYS AS IDENTITY,
  PRIMARY KEY (owner_id, source, external_id),
  FOREIGN KEY (transaction_id, owner_id) REFERENCES transactions(id, owner_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS transaction_sources_primary_idx ON transaction_sources (transaction_id) WHERE is_primary;
CREATE INDEX IF NOT EXISTS transaction_sources_tx_idx ON transaction_sources (transaction_id);

CREATE TABLE IF NOT EXISTS bills (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES profiles(user_id),
  assigned_to text REFERENCES profiles(user_id),
  title text NOT NULL,
  amount numeric(18, 2) NOT NULL CHECK (amount > 0),
  due_on date NOT NULL,
  recurring boolean NOT NULL,
  shared boolean NOT NULL,
  sort_order bigint GENERATED ALWAYS AS IDENTITY
);
CREATE INDEX IF NOT EXISTS bills_responsible_due_idx ON bills (assigned_to, due_on);

CREATE TABLE IF NOT EXISTS bill_payments (
  bill_id text NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  month date NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
  sort_order bigint GENERATED ALWAYS AS IDENTITY,
  PRIMARY KEY (bill_id, month)
);

CREATE TABLE IF NOT EXISTS goals (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES profiles(user_id),
  title text NOT NULL,
  shared boolean NOT NULL,
  target numeric(18, 2) NOT NULL CHECK (target > 0),
  saved numeric(18, 2) NOT NULL CHECK (saved >= 0),
  deadline date NOT NULL,
  icon text NOT NULL,
  sort_order bigint GENERATED ALWAYS AS IDENTITY
);

CREATE TABLE IF NOT EXISTS spending_limits (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES profiles(user_id),
  category text NOT NULL,
  amount numeric(18, 2) NOT NULL CHECK (amount > 0),
  shared boolean NOT NULL,
  sort_order bigint GENERATED ALWAYS AS IDENTITY
);
CREATE UNIQUE INDEX IF NOT EXISTS spending_limits_personal_idx ON spending_limits (owner_id, category) WHERE NOT shared;
CREATE UNIQUE INDEX IF NOT EXISTS spending_limits_shared_idx ON spending_limits (category) WHERE shared;

CREATE TABLE IF NOT EXISTS category_rules (
  owner_id text NOT NULL REFERENCES profiles(user_id),
  pattern text NOT NULL,
  category text NOT NULL,
  PRIMARY KEY (owner_id, pattern)
);
