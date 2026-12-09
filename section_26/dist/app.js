// Static build for GitHub Pages. The Express app in the parent folder
// still runs with npm start. This copy keeps essays in localStorage.

const storageKey = "bootcamp-lesson-215-essays";

const seed = [
  {
    id: 1,
    title: "Write the First Draft Badly",
    body: "The blank page feels heavier than the work itself. A first draft only has one job: to exist. Sentences can be clumsy. The point can wander. You can fix all of that later, but you cannot edit a page that was never written.\n\nSet a small target, such as one paragraph, and stop when you reach it. The next session starts from something real instead of from nothing.",
  },
  {
    id: 2,
    title: "Keep the Page Quiet",
    body: "A page full of boxes, badges, and sidebars asks the reader to work before they have even started reading. A title, a few paragraphs, and a clear link back home are enough for an essay.\n\nDecoration is easy to add and hard to remove. Start with the words. Add a color or a button only when the page is hard to use without it.",
  },
  {
    id: 3,
    title: "Small Tools, Finished Work",
    body: "A blog does not need a database on the first day. An array in memory is enough to learn how a post is created, shown, changed, and removed.\n\nThe limit is honest: restart the server and the new posts are gone. That is a feature of this version, not a surprise. Once the routes feel solid, saving the posts is a separate problem.",
  },
];

const app = document.querySelector("#app");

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
    if (saved && Array.isArray(saved.posts) && Number.isInteger(saved.nextId)) {
      return saved;
    }
  } catch {
    // A broken saved value falls back to the three starter essays.
  }

  return { nextId: 4, posts: seed.map((post) => ({ ...post })) };
}

function saveState(state) {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function parseRoute() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path] = raw.split("?");
  const parts = path.split("/").filter(Boolean);

  if (parts.length === 0) {
    return { name: "list" };
  }
  if (parts.length === 1 && parts[0] === "new") {
    return { name: "new" };
  }
  if (parts[0] === "posts" && /^\d+$/.test(parts[1] || "")) {
    const id = Number(parts[1]);
    if (parts.length === 2) {
      return { name: "post", id };
    }
    if (parts.length === 3 && parts[2] === "edit") {
      return { name: "edit", id };
    }
  }

  return { name: "missing" };
}

function findPost(state, id) {
  return state.posts.find((post) => post.id === id);
}

function show(title, html) {
  document.title = title;
  app.innerHTML = html;
}

function listPage(state) {
  const items = state.posts
    .map(
      (post) =>
        `<li><a href="#/posts/${post.id}">${escapeHtml(post.title)}</a></li>`
    )
    .join("");

  show(
    "Essays",
    `<h1>Essays</h1>
     <p class="intro">Short notes, listed by title. In this GitHub Pages copy they stay in this browser.</p>
     ${
       state.posts.length
         ? `<ul class="essays">${items}</ul>`
         : `<p>No essays yet. <a href="#/new">Write one</a>.</p>`
     }`
  );
}

function postPage(post) {
  show(
    post.title,
    `<article>
       <h1>${escapeHtml(post.title)}</h1>
       <div class="essay">${escapeHtml(post.body)}</div>
       <div class="actions">
         <a href="#/posts/${post.id}/edit">Edit</a>
         <form id="delete-form">
           <button type="submit">Delete</button>
         </form>
         <a href="#/">All essays</a>
       </div>
     </article>`
  );

  document.querySelector("#delete-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!window.confirm("Delete this essay?")) {
      return;
    }
    const state = loadState();
    state.posts = state.posts.filter((item) => item.id !== post.id);
    saveState(state);
    location.hash = "#/";
  });
}

function formPage({ heading, button, post, error, onSubmit }) {
  show(
    heading,
    `<h1>${escapeHtml(heading)}</h1>
     ${error ? `<p class="error">${escapeHtml(error)}</p>` : ""}
     <form id="editor" class="editor">
       <label for="title">Title</label>
       <input id="title" name="title" type="text" value="${escapeHtml(post.title)}" required>
       <label for="body">Text</label>
       <textarea id="body" name="body" rows="14" required>${escapeHtml(post.body)}</textarea>
       <div class="actions">
         <button type="submit">${escapeHtml(button)}</button>
         <a href="#/">Cancel</a>
       </div>
     </form>`
  );

  document.querySelector("#editor").addEventListener("submit", (event) => {
    event.preventDefault();
    const title = document.querySelector("#title").value.trim();
    const body = document.querySelector("#body").value.trim();
    if (!title || !body) {
      onSubmit({ title, body, error: "A title and some text are both required." });
      return;
    }
    onSubmit({ title, body, error: "" });
  });
}

function openNew(draft) {
  formPage({
    heading: "New Essay",
    button: "Publish",
    post: draft,
    error: draft.error || "",
    onSubmit(result) {
      if (result.error) {
        openNew(result);
        return;
      }
      const next = loadState();
      next.posts.unshift({
        id: next.nextId,
        title: result.title,
        body: result.body,
      });
      next.nextId += 1;
      saveState(next);
      location.hash = "#/";
    },
  });
}

function openEdit(post, error) {
  formPage({
    heading: "Edit Essay",
    button: "Save",
    post: error ? { title: post.title, body: post.body } : post,
    error,
    onSubmit(result) {
      if (result.error) {
        openEdit(
          { ...post, title: result.title, body: result.body },
          result.error
        );
        return;
      }
      const next = loadState();
      const current = findPost(next, post.id);
      if (!current) {
        location.hash = "#/";
        return;
      }
      current.title = result.title;
      current.body = result.body;
      saveState(next);
      location.hash = `#/posts/${post.id}`;
    },
  });
}

function render() {
  const state = loadState();
  const route = parseRoute();

  if (route.name === "list") {
    listPage(state);
    return;
  }

  if (route.name === "new") {
    openNew({ title: "", body: "", error: "" });
    return;
  }

  const post = route.id ? findPost(state, route.id) : null;

  if (route.name === "post") {
    if (!post) {
      show(
        "Not found",
        `<h1>Not found</h1><p>That essay is not here. <a href="#/">Back to the list</a>.</p>`
      );
      return;
    }
    postPage(post);
    return;
  }

  if (route.name === "edit") {
    if (!post) {
      show(
        "Not found",
        `<h1>Not found</h1><p>That essay is not here. <a href="#/">Back to the list</a>.</p>`
      );
      return;
    }
    openEdit(post, "");
    return;
  }

  show(
    "Not found",
    `<h1>Not found</h1><p>That essay is not here. <a href="#/">Back to the list</a>.</p>`
  );
}

window.addEventListener("hashchange", render);
render();
