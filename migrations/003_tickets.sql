CREATE TABLE tickets (
  id text PRIMARY KEY,
  event_id text NOT NULL REFERENCES events (id),
  code text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
  channel text NOT NULL CHECK (channel IN ('web', 'partner')),
  buyer_user_id text REFERENCES users (id),
  buyer_email text NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents > 0),
  checked_in_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK ((channel = 'web') = (buyer_user_id IS NOT NULL)),
  CHECK (checked_in_at IS NULL OR status IN ('confirmed', 'refunded'))
);

CREATE INDEX tickets_event_id_status ON tickets (event_id, status);
CREATE INDEX tickets_buyer_user_id ON tickets (buyer_user_id);

-- Fila durável do gateway simulado: a resposta já decidida e a hora em que ela chega.
CREATE TABLE payment_requests (
  ticket_id text PRIMARY KEY REFERENCES tickets (id),
  approved boolean NOT NULL,
  respond_at timestamptz NOT NULL,
  settled_at timestamptz
);

CREATE INDEX payment_requests_unsettled ON payment_requests (respond_at) WHERE settled_at IS NULL;
