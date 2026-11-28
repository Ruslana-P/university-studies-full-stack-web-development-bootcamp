import express from "express";
import axios from "axios";
import pg from "pg";
import os from "os";

const { Pool } = pg;

// node-pg otherwise turns a DATE into a JS Date at UTC midnight, which
// shows the previous day in timezones ahead of UTC. Keep the raw calendar day.
pg.types.setTypeParser(1082, (value) => value);

// A Pool checks out a connection per query. The lessons use one Client;
// a pool is the same library, and it fits a server that handles more than
// one page at a time.
const pool = new Pool({
  user: process.env.PGUSER || os.userInfo().username,
  host: process.env.PGHOST || "127.0.0.1",
  database: process.env.PGDATABASE || "booknotes",
  password: process.env.PGPASSWORD || "",
  port: Number(process.env.PGPORT || 5433),
});

const app = express();
const port = process.env.PORT || 3000;

// Only these keys are allowed into the ORDER BY clause.
// The query string is never pasted into the SQL itself.
const sorts = {
  rating: {
    label: "rating",
    sql: "rating DESC, date_read DESC NULLS LAST, title ASC",
  },
  recent: {
    label: "recency",
    sql: "date_read DESC NULLS LAST, rating DESC, title ASC",
  },
  title: {
    label: "title",
    sql: "title ASC",
  },
};

const library = axios.create({
  baseURL: "https://openlibrary.org",
  timeout: 8000,
});

app.set("view engine", "ejs");
app.use(express.urlencoded({ extended: true }));
app.use(express.static("public"));

let databaseReady = false;
let databaseMessage =
  "The book database is not running. From this folder, run: bash scripts/setup-db.sh";

function coverUrl(coverId, size) {
  if (!coverId) {
    return "";
  }
  // Open Library serves the file directly. S, M, and L are the sizes they offer.
  return `https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg`;
}

function formatDate(iso) {
  if (!iso) {
    return "";
  }
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function present(row) {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    coverId: row.cover_id,
    cover: coverUrl(row.cover_id, "M"),
    coverLarge: coverUrl(row.cover_id, "L"),
    rating: row.rating,
    dateRead: row.date_read || "",
    dateLabel: formatDate(row.date_read),
    notes: row.notes || "",
  };
}

function isRealDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function coverIdFrom(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// The form posts plain fields. Check them before they reach SQL.
function readNote(body) {
  const rating = Number(body.rating);
  const dateRead = String(body.date_read || "").trim();
  const notes = String(body.notes || "").trim();
  const errors = [];

  if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
    errors.push("Choose a rating from 1 to 10.");
  }
  if (dateRead && !isRealDate(dateRead)) {
    errors.push("The finished date is not a real date.");
  }
  if (!notes) {
    errors.push("Write the part you want to remember.");
  }
  if (notes.length > 8000) {
    errors.push("That note is too long to keep.");
  }

  return {
    rating,
    dateRead: dateRead || null,
    notes,
    errors,
  };
}

function view(res, status, template, data) {
  res.status(status).render(template, {
    title: "Margin",
    error: null,
    errors: [],
    query: "",
    results: [],
    books: [],
    book: null,
    sort: "rating",
    ...data,
  });
}

app.use((req, res, next) => {
  if (databaseReady) {
    return next();
  }
  view(res, 503, "message.ejs", {
    title: "Database",
    message: databaseMessage,
  });
});

app.get("/", async (req, res) => {
  const sort = sorts[req.query.sort] ? req.query.sort : "rating";

  try {
    // sorts[sort].sql is one of the three strings above, not user text.
    const result = await pool.query(
      `SELECT id, title, author, cover_id, rating, date_read, notes
       FROM books
       ORDER BY ${sorts[sort].sql}`
    );
    view(res, 200, "index.ejs", {
      title: "Books",
      sort,
      books: result.rows.map(present),
    });
  } catch (error) {
    console.error("Could not list books:", error.message);
    view(res, 500, "message.ejs", {
      title: "Books",
      message: "The book list could not be read.",
    });
  }
});

app.get("/books/new", async (req, res) => {
  const title = typeof req.query.title === "string" ? req.query.title.trim() : "";
  const author = typeof req.query.author === "string" ? req.query.author.trim() : "";
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";

  // A chosen search result arrives as title + author, without a new search.
  if (title && author && !query) {
    return view(res, 200, "form.ejs", {
      title: "New note",
      mode: "new",
      book: {
        title,
        author,
        coverId: coverIdFrom(req.query.cover_id),
        coverLarge: coverUrl(coverIdFrom(req.query.cover_id), "L"),
        rating: 7,
        dateRead: "",
        notes: "",
      },
    });
  }

  if (!query) {
    return view(res, 200, "search.ejs", { title: "Add a book" });
  }

  try {
    const response = await library.get("/search.json", {
      params: {
        q: query,
        limit: 8,
        fields: "key,title,author_name,cover_i,first_publish_year",
      },
    });
    const docs = Array.isArray(response.data.docs) ? response.data.docs : [];
    const results = docs.filter((doc) => doc.title).map((doc) => {
      const names = Array.isArray(doc.author_name) ? doc.author_name.slice(0, 3) : [];
      const authorName = names.length ? names.join(", ") : "Unknown author";
      const coverId = doc.cover_i || null;
      return {
        title: doc.title,
        author: authorName,
        year: doc.first_publish_year || "",
        cover: coverUrl(coverId, "S"),
        href:
          "/books/new?" +
          new URLSearchParams({
            title: doc.title,
            author: authorName,
            cover_id: coverId ? String(coverId) : "",
          }).toString(),
      };
    });

    view(res, 200, "search.ejs", {
      title: query,
      query,
      results,
      error: results.length
        ? null
        : `No book matched "${query}". Try a shorter title.`,
    });
  } catch (error) {
    const status = error.response ? error.response.status : error.message;
    console.error("Open Library search failed:", status);
    view(res, 502, "search.ejs", {
      title: "Add a book",
      query,
      error: "Open Library did not answer. Try the search again in a moment.",
    });
  }
});

app.post("/books", async (req, res) => {
  const title = String(req.body.title || "").trim();
  const author = String(req.body.author || "").trim();
  const coverId = coverIdFrom(req.body.cover_id);
  const note = readNote(req.body);
  const book = {
    title,
    author,
    coverId,
    coverLarge: coverUrl(coverId, "L"),
    rating: note.rating,
    dateRead: note.dateRead || "",
    notes: note.notes,
  };

  if (!title || !author) {
    note.errors.unshift("Choose a book from the search first.");
  }
  if (title.length > 300 || author.length > 300) {
    note.errors.push("The title or the author name is too long.");
  }
  if (note.errors.length) {
    return view(res, 400, "form.ejs", {
      title: "New note",
      mode: "new",
      book,
      errors: note.errors,
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO books (title, author, cover_id, rating, date_read, notes)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [title, author, coverId, note.rating, note.dateRead, note.notes]
    );
    res.redirect(`/books/${result.rows[0].id}`);
  } catch (error) {
    console.error("Could not save book:", error.message);
    view(res, 500, "form.ejs", {
      title: "New note",
      mode: "new",
      book,
      errors: ["The note could not be saved."],
    });
  }
});

async function findBook(id) {
  if (!/^\d+$/.test(String(id))) {
    return { error: 400 };
  }
  const result = await pool.query(
    `SELECT id, title, author, cover_id, rating, date_read, notes
     FROM books
     WHERE id = $1`,
    [id]
  );
  if (!result.rows.length) {
    return { error: 404 };
  }
  return { book: present(result.rows[0]) };
}

function missingBook(res, status) {
  view(res, status, "message.ejs", {
    title: status === 400 ? "Not a book" : "Not in the log",
    message:
      status === 400
        ? "That address is not a book id."
        : "That book is not in the log.",
  });
}

app.get("/books/:id", async (req, res) => {
  try {
    const found = await findBook(req.params.id);
    if (found.error) {
      return missingBook(res, found.error);
    }
    view(res, 200, "book.ejs", { title: found.book.title, book: found.book });
  } catch (error) {
    console.error("Could not read book:", error.message);
    view(res, 500, "message.ejs", {
      title: "Book",
      message: "That note could not be read.",
    });
  }
});

app.get("/books/:id/edit", async (req, res) => {
  try {
    const found = await findBook(req.params.id);
    if (found.error) {
      return missingBook(res, found.error);
    }
    view(res, 200, "form.ejs", {
      title: `Edit ${found.book.title}`,
      mode: "edit",
      book: found.book,
    });
  } catch (error) {
    console.error("Could not open edit form:", error.message);
    view(res, 500, "message.ejs", {
      title: "Edit",
      message: "That note could not be opened for editing.",
    });
  }
});

app.post("/books/:id/edit", async (req, res) => {
  try {
    const found = await findBook(req.params.id);
    if (found.error) {
      return missingBook(res, found.error);
    }

    const note = readNote(req.body);
    const book = {
      ...found.book,
      rating: note.rating,
      dateRead: note.dateRead || "",
      notes: note.notes,
    };

    if (note.errors.length) {
      return view(res, 400, "form.ejs", {
        title: `Edit ${found.book.title}`,
        mode: "edit",
        book,
        errors: note.errors,
      });
    }

    await pool.query(
      `UPDATE books
       SET rating = $1, date_read = $2, notes = $3
       WHERE id = $4`,
      [note.rating, note.dateRead, note.notes, found.book.id]
    );
    res.redirect(`/books/${found.book.id}`);
  } catch (error) {
    console.error("Could not update book:", error.message);
    view(res, 500, "message.ejs", {
      title: "Edit",
      message: "The note could not be updated.",
    });
  }
});

app.post("/books/:id/delete", async (req, res) => {
  try {
    const found = await findBook(req.params.id);
    if (found.error) {
      return missingBook(res, found.error);
    }
    await pool.query("DELETE FROM books WHERE id = $1", [found.book.id]);
    res.redirect("/");
  } catch (error) {
    console.error("Could not delete book:", error.message);
    view(res, 500, "message.ejs", {
      title: "Delete",
      message: "The book could not be deleted.",
    });
  }
});

app.use((req, res) => {
  view(res, 404, "message.ejs", {
    title: "Not found",
    message: "That page is not part of the log.",
  });
});

async function prepareDatabase() {
  try {
    // Same table as queries.sql. Creating it here means a new empty
    // database still has somewhere to store the first book.
    await pool.query(`
      CREATE TABLE IF NOT EXISTS books (
        id SERIAL PRIMARY KEY,
        title TEXT NOT NULL,
        author TEXT NOT NULL,
        cover_id INTEGER,
        rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 10),
        date_read DATE,
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    databaseReady = true;
  } catch (error) {
    console.error("Database is not ready:", error.message);
  }
}

prepareDatabase().then(() => {
  app.listen(port, () => {
    console.log(`Margin is running at http://localhost:${port}`);
  });
});
