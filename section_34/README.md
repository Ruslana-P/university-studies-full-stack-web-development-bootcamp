# Margin

A reading log for books you have finished. Each book keeps a rating, the day you finished it, the notes you want to remember, and a cover from [Open Library](https://openlibrary.org/dev/docs/api/covers). The list can be sorted by rating, by recency, or by title.

Notes are stored in PostgreSQL. The server reads and writes them with `pg`. Covers are not stored as files: the database keeps the Open Library cover id, and the page asks Open Library for the image.

## Database address

```
host:     127.0.0.1
port:     5433
database: booknotes
user:     your Linux username
password: none (this local server trusts connections from this machine)
```

Connection string:

```
postgresql://127.0.0.1:5433/booknotes
```

Port 5432 is already taken on this machine by a different Postgres server, and the course password `123456` is not accepted there. This project uses its own server on port 5433. The data files live in `~/.local/share/booknotes-pg`.

There is one table, `books`:

| column | what it stores |
| --- | --- |
| id | number, generated |
| title | book title |
| author | author or authors |
| cover_id | Open Library cover id |
| rating | whole number from 1 to 10 |
| date_read | day you finished it |
| notes | the part worth keeping |
| created_at | when the row was added |

A note belongs to one book, so there is no second table.

## Run it

From this folder, the first time:

```bash
bash scripts/setup-db.sh
npm install
npx nodemon index.js
```

Then open http://localhost:3000

`npm start` runs the server once. `npm run dev` is the same as the nodemon command. If you reboot the computer, start the database again with `bash scripts/setup-db.sh` before the app.

To use the Postgres from class instead (user `postgres`, password `123456`, port `5432`), create a database named `booknotes`, run `queries.sql` in it, and start the app with:

```bash
PGUSER=postgres PGPASSWORD=123456 PGPORT=5432 PGDATABASE=booknotes npx nodemon index.js
```

## Routes

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/` | List books. `?sort=` can be `rating`, `recent`, or `title` |
| GET | `/books/new` | Search Open Library, then write a note for one result |
| POST | `/books` | Insert a book |
| GET | `/books/:id` | Read one note |
| GET | `/books/:id/edit` | Change the rating, date, or note |
| POST | `/books/:id/edit` | Update that book |
| POST | `/books/:id/delete` | Delete that book |

## Share it

```bash
git init
git add .
git commit -m "Add a reading log stored in PostgreSQL."
```

Create an empty repository on GitHub, then push with the remote URL GitHub shows you. Do not commit `node_modules`. The database files stay in your home folder, outside this project.
