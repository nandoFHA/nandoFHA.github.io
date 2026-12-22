CREATE TABLE IF NOT EXISTS appointments (
  workspace uuid NOT NULL,
  patient text NOT NULL CHECK (patient IN ('Ana', 'Bruno')),
  doctor text NOT NULL,
  day date NOT NULL,
  slot text NOT NULL,
  PRIMARY KEY (workspace, patient),
  UNIQUE (workspace, doctor, day, slot)
);
