// Static build for GitHub Pages. The Express app in the parent folder
// still uses PostgreSQL. This copy keeps the same notes in localStorage
// and still loads covers from Open Library.

const storageKey = "bootcamp-lesson-265-books";
const app = document.querySelector("#app");
let requestId = 0;

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && Array.isArray(saved.books) && Number.isInteger(saved.nextId)) {
      return saved;
    }
  } catch {
    // Ignore a broken saved value and start from an empty log.
  }
  return { nextId: 1, books: [] };
}

function saveState(state) {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function coverUrl(coverId, size) {
  if (!coverId) {
    return "";
  }
  return `https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg`;
}

function coverIdFrom(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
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

function present(book) {
  return {
    ...book,
    cover: coverUrl(book.coverId, "M"),
    coverLarge: coverUrl(book.coverId, "L"),
    dateLabel: formatDate(book.dateRead),
  };
}

function compareDateDesc(a, b) {
  if (!a.dateRead && !b.dateRead) {
    return 0;
  }
  if (!a.dateRead) {
    return 1;
  }
  if (!b.dateRead) {
    return -1;
  }
  return b.dateRead.localeCompare(a.dateRead);
}

function sortBooks(books, sort) {
  const copy = books.slice();
  const byTitle = (a, b) => a.title.localeCompare(b.title);
  if (sort === "recent") {
    copy.sort((a, b) => compareDateDesc(a, b) || b.rating - a.rating || byTitle(a, b));
  } else if (sort === "title") {
    copy.sort(byTitle);
  } else {
    copy.sort((a, b) => b.rating - a.rating || compareDateDesc(a, b) || byTitle(a, b));
  }
  return copy;
}

function parseRoute() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path, queryString] = raw.split("?");
  const params = new URLSearchParams(queryString || "");
  const parts = path.split("/").filter(Boolean);
  const sort = ["rating", "recent", "title"].includes(params.get("sort"))
    ? params.get("sort")
    : "rating";

  if (parts.length === 0) {
    return { name: "list", sort };
  }
  if (parts.length === 2 && parts[0] === "books" && parts[1] === "new") {
    return {
      name: "new",
      query: (params.get("q") || "").trim(),
      title: (params.get("title") || "").trim(),
      author: (params.get("author") || "").trim(),
      coverId: coverIdFrom(params.get("cover_id")),
    };
  }
  if (parts[0] === "books" && /^\d+$/.test(parts[1] || "")) {
    const id = Number(parts[1]);
    if (parts.length === 2) {
      return { name: "book", id };
    }
    if (parts.length === 3 && parts[2] === "edit") {
      return { name: "edit", id };
    }
  }

  return { name: "missing" };
}

function shell(title, body) {
  document.title = `${title} · Margin`;
  app.innerHTML = `<header class="top">
      <div class="top-row">
        <a class="brand" href="#/">Margin</a>
        <a class="add" href="#/books/new">Add a book</a>
      </div>
      <p class="tagline">Notes from books after they are finished. On this page they stay in this browser.</p>
    </header>
    <main>${body}</main>`;
  document.querySelectorAll("img.cover").forEach((img) => {
    img.addEventListener("error", () => {
      const blank = document.createElement("span");
      blank.className = img.className.replace("cover", "cover missing");
      blank.setAttribute("aria-hidden", "true");
      img.replaceWith(blank);
    });
  });
}

function coverHtml(book, large) {
  const src = large ? book.coverLarge : book.cover;
  const size = large ? "cover large" : "cover";
  if (!src) {
    return `<span class="${size} missing" aria-hidden="true"></span>`;
  }
  const alt = large ? ` alt="${escapeHtml(book.title)}"` : ' alt=""';
  return `<img class="${size}" src="${escapeHtml(src)}"${alt}>`;
}

function readNote(form) {
  const rating = Number(form.rating);
  const dateRead = String(form.dateRead || "").trim();
  const notes = String(form.notes || "").trim();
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

  return { rating, dateRead, notes, errors };
}

function bindRating() {
  const rating = document.querySelector("[data-rating]");
  const ratingValue = document.querySelector("[data-rating-value]");
  if (!rating || !ratingValue) {
    return;
  }
  const showRating = () => {
    ratingValue.textContent = `${rating.value}/10`;
  };
  rating.addEventListener("input", showRating);
  showRating();
}

function listPage(sort) {
  const books = sortBooks(loadState().books, sort).map(present);
  const link = (key, label) => {
    const current = sort === key ? ' aria-current="page"' : "";
    return `<a href="#/?sort=${key}"${current}>${label}</a>`;
  };
  const rows = books
    .map((book) => {
      return `<li>
        <a class="book-row" href="#/books/${book.id}">
          ${coverHtml(book, false)}
          <span class="identity">
            <span class="name">${escapeHtml(book.title)}</span>
            <span class="author">${escapeHtml(book.author)}</span>
          </span>
          <span class="rating">${book.rating}/10</span>
          <span class="when">${escapeHtml(book.dateLabel || "No date")}</span>
        </a>
      </li>`;
    })
    .join("");

  shell(
    "Books",
    `<p class="sort">Sort by ${link("rating", "rating")} ${link("recent", "recency")} ${link("title", "title")}</p>
     ${
       books.length
         ? `<ul class="books">${rows}</ul>`
         : `<p class="empty">No books yet. <a href="#/books/new">Add the last one you finished.</a></p>`
     }`
  );
}

function messagePage(title, message) {
  shell(title, `<p class="notice" role="alert">${escapeHtml(message)}</p>`);
}

function noteForm(book, mode, errors) {
  const errorList = errors.length
    ? `<ul class="notice" role="alert">${errors
        .map((item) => `<li>${escapeHtml(item)}</li>`)
        .join("")}</ul>`
    : "";
  const hidden =
    mode === "new"
      ? `<input type="hidden" name="title" value="${escapeHtml(book.title)}">
         <input type="hidden" name="author" value="${escapeHtml(book.author)}">
         <input type="hidden" name="cover_id" value="${escapeHtml(book.coverId || "")}">`
      : "";
  const rating = book.rating >= 1 && book.rating <= 10 ? book.rating : 7;

  shell(
    mode === "edit" ? `Edit ${book.title}` : "New note",
    `<h1>${mode === "edit" ? "Edit note" : "Write the note"}</h1>
     ${errorList}
     <article class="note compact">
       ${coverHtml(book, true)}
       <div>
         <p class="name">${escapeHtml(book.title)}</p>
         <p class="author">${escapeHtml(book.author)}</p>
       </div>
     </article>
     <form class="note-form" id="note-form">
       ${hidden}
       <label for="rating">Rating <span data-rating-value>${rating}/10</span></label>
       <input id="rating" data-rating type="range" name="rating" min="1" max="10" value="${rating}">
       <label for="date_read">Finished</label>
       <input id="date_read" type="date" name="date_read" value="${escapeHtml(book.dateRead || "")}">
       <label for="notes">What is worth remembering</label>
       <textarea id="notes" name="notes" rows="10" required>${escapeHtml(book.notes || "")}</textarea>
       <button type="submit">${mode === "edit" ? "Save changes" : "Save book"}</button>
     </form>`
  );
  bindRating();
}

function searchPage(query, results, error) {
  const cards = results
    .map((book) => {
      const href =
        "#/books/new?" +
        new URLSearchParams({
          title: book.title,
          author: book.author,
          cover_id: book.coverId ? String(book.coverId) : "",
        }).toString();
      return `<li>
        <a class="result" href="${escapeHtml(href)}">
          ${
            book.cover
              ? `<img class="cover" src="${escapeHtml(book.cover)}" alt="">`
              : `<span class="cover missing" aria-hidden="true"></span>`
          }
          <span>
            <span class="name">${escapeHtml(book.title)}</span>
            <span class="author">${escapeHtml(book.author)}${
              book.year ? `, ${escapeHtml(book.year)}` : ""
            }</span>
          </span>
        </a>
      </li>`;
    })
    .join("");

  shell(
    query || "Add a book",
    `<h1>Add a book</h1>
     <form class="search" id="search-form">
       <label for="q">Title or author</label>
       <div class="search-row">
         <input id="q" type="search" name="q" value="${escapeHtml(query)}" maxlength="120" required>
         <button type="submit">Search</button>
       </div>
     </form>
     ${error ? `<p class="notice" role="alert">${escapeHtml(error)}</p>` : ""}
     ${cards ? `<ul class="results">${cards}</ul>` : ""}`
  );

  document.querySelector("#search-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const nextQuery = document.querySelector("#q").value.trim();
    if (!nextQuery) {
      return;
    }
    location.hash = `#/books/new?q=${encodeURIComponent(nextQuery)}`;
  });
}

async function showSearch(query) {
  const id = requestId;
  searchPage(query, [], "");
  const form = document.querySelector("#search-form");
  const note = document.createElement("p");
  note.className = "empty";
  note.textContent = "Searching Open Library…";
  form.after(note);

  try {
    const url = new URL("https://openlibrary.org/search.json");
    url.searchParams.set("q", query);
    url.searchParams.set("limit", "8");
    url.searchParams.set("fields", "key,title,author_name,cover_i,first_publish_year");
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) {
      throw new Error(String(response.status));
    }
    const data = await response.json();
    if (id !== requestId) {
      return;
    }
    const docs = Array.isArray(data.docs) ? data.docs : [];
    const results = docs
      .filter((doc) => doc.title)
      .map((doc) => {
        const names = Array.isArray(doc.author_name) ? doc.author_name.slice(0, 3) : [];
        return {
          title: doc.title,
          author: names.length ? names.join(", ") : "Unknown author",
          year: doc.first_publish_year || "",
          coverId: doc.cover_i || null,
          cover: coverUrl(doc.cover_i || null, "S"),
        };
      });
    searchPage(
      query,
      results,
      results.length ? "" : `No book matched "${query}". Try a shorter title.`
    );
  } catch {
    if (id !== requestId) {
      return;
    }
    searchPage(
      query,
      [],
      "Open Library did not answer. Try the search again in a moment."
    );
  }
}

function bookPage(book) {
  const view = present(book);
  shell(
    view.title,
    `<p class="back"><a href="#/">All books</a></p>
     <article class="note">
       ${coverHtml(view, true)}
       <div>
         <h1>${escapeHtml(view.title)}</h1>
         <p class="author">${escapeHtml(view.author)}</p>
         <p class="meta">
           <span>${view.rating}/10</span>
           ${view.dateLabel ? `<span>${escapeHtml(view.dateLabel)}</span>` : ""}
         </p>
         <p class="tools"><a href="#/books/${view.id}/edit">Edit this note</a></p>
       </div>
     </article>
     <div class="prose">${escapeHtml(view.notes)}</div>
     <form class="danger-form" id="delete-form">
       <p>Deleting removes this book and its notes from this browser.</p>
       <button type="submit">Delete this book</button>
     </form>`
  );

  document.querySelector("#delete-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const state = loadState();
    state.books = state.books.filter((item) => item.id !== book.id);
    saveState(state);
    location.hash = "#/";
  });
}

function bindNoteForm(book, mode) {
  document.querySelector("#note-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const note = readNote({
      rating: document.querySelector("#rating").value,
      dateRead: document.querySelector("#date_read").value,
      notes: document.querySelector("#notes").value,
    });
    const nextBook = {
      ...book,
      rating: note.rating,
      dateRead: note.dateRead,
      notes: note.notes,
    };

    if (mode === "new") {
      if (!nextBook.title || !nextBook.author) {
        note.errors.unshift("Choose a book from the search first.");
      }
      if (nextBook.title.length > 300 || nextBook.author.length > 300) {
        note.errors.push("The title or the author name is too long.");
      }
    }

    if (note.errors.length) {
      noteForm(present(nextBook), mode, note.errors);
      bindNoteForm(nextBook, mode);
      return;
    }

    const state = loadState();
    if (mode === "new") {
      const id = state.nextId;
      state.nextId += 1;
      state.books.push({
        id,
        title: nextBook.title,
        author: nextBook.author,
        coverId: nextBook.coverId,
        rating: note.rating,
        dateRead: note.dateRead,
        notes: note.notes,
      });
      saveState(state);
      location.hash = `#/books/${id}`;
      return;
    }

    const current = state.books.find((item) => item.id === book.id);
    if (!current) {
      location.hash = "#/";
      return;
    }
    current.rating = note.rating;
    current.dateRead = note.dateRead;
    current.notes = note.notes;
    saveState(state);
    location.hash = `#/books/${book.id}`;
  });
}

function render() {
  requestId += 1;
  const route = parseRoute();
  const state = loadState();

  if (route.name === "list") {
    listPage(route.sort);
    return;
  }

  if (route.name === "new") {
    if (route.title && route.author && !route.query) {
      const book = {
        title: route.title,
        author: route.author,
        coverId: route.coverId,
        rating: 7,
        dateRead: "",
        notes: "",
      };
      noteForm(present(book), "new", []);
      bindNoteForm(book, "new");
      return;
    }
    if (!route.query) {
      searchPage("", [], "");
      return;
    }
    showSearch(route.query);
    return;
  }

  if (route.name === "book" || route.name === "edit") {
    const book = state.books.find((item) => item.id === route.id);
    if (!book) {
      messagePage("Not in the log", "That book is not in the log.");
      return;
    }
    if (route.name === "edit") {
      noteForm(present(book), "edit", []);
      bindNoteForm(book, "edit");
      return;
    }
    bookPage(book);
    return;
  }

  messagePage("Not in the log", "That book is not in the log.");
}

window.addEventListener("hashchange", render);
render();
