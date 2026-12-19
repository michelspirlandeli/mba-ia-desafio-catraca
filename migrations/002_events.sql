-- Estado derivado: cancelado se cancelled_at; senão publicado se published_at; senão rascunho.
CREATE TABLE events (
  id text PRIMARY KEY,
  organizer_id text NOT NULL REFERENCES users (id),
  name text NOT NULL,
  starts_at timestamptz NOT NULL,
  venue text NOT NULL,
  capacity integer NOT NULL CHECK (capacity >= 1),
  price_cents integer NOT NULL CHECK (price_cents > 0),
  published_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX events_organizer_id ON events (organizer_id);
