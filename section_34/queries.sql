-- Margin keeps one row per finished book.
-- There is no second table: a note belongs to exactly one book,
-- and a book does not need a separate authors table for this log.
--
--   books
--   -----------------------------------------
--   id           SERIAL PRIMARY KEY
--   title        TEXT          NOT NULL
--   author       TEXT          NOT NULL
--   cover_id     INTEGER       Open Library cover id, used to build the image URL
--   rating       SMALLINT      1 to 10
--   date_read    DATE          when you finished it; null if you did not record a day
--   notes        TEXT          the part worth keeping
--   created_at   TIMESTAMPTZ   when the row was added

CREATE TABLE IF NOT EXISTS books (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  cover_id INTEGER,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 10),
  date_read DATE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Sample rows, loaded only while the table is empty.
-- Re-running this file will not duplicate them.
INSERT INTO books (title, author, cover_id, rating, date_read, notes)
SELECT
  title,
  author,
  cover_id::integer,
  rating::smallint,
  date_read::date,
  notes
FROM (
  VALUES
    (
      'Atomic Habits',
      'James Clear',
      '12539702',
      '7',
      '2024-06-03',
      'The useful part is smaller than the book. A habit sticks when the cue is obvious and the first step is almost too small to refuse. I started leaving the book I meant to read on the chair I actually sit in. The identity chapter is the one worth keeping. The rest repeats that point with new stories.'
    ),
    (
      'Thinking, Fast and Slow',
      'Daniel Kahneman',
      '13290711',
      '8',
      '2023-11-20',
      'System 1 and System 2 name a feeling I already knew: I answer before I have looked. The chapter on what you see is all there is changed how I read a confident explanation. I do not remember the statistics. I remember to ask what was left out of the story.'
    ),
    (
      'Bird by Bird',
      'Anne Lamott',
      '240973',
      '9',
      '2025-01-08',
      'The short assignments are the whole method. One paragraph, one memory, then stop. Perfectionism gets a chapter because it is the reason the page stays empty. I wrote "one-inch picture frame" on a card and put it above the desk.'
    ),
    (
      'The Psychology of Everyday Things',
      'Donald A. Norman',
      '10007224',
      '9',
      '2024-02-11',
      'Later editions are called The Design of Everyday Things. A door that needs a sign is a door that failed. The link between a control and what it changes should be visible without a manual. I notice bad doors now, which is either the point of the book or a mild curse.'
    )
) AS seed(title, author, cover_id, rating, date_read, notes)
WHERE NOT EXISTS (SELECT 1 FROM books);
