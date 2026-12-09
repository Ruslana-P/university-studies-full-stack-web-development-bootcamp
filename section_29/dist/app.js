// Static build for GitHub Pages. The Express app in the parent folder
// still runs with npm start. This copy asks TheCocktailDB from the browser.

const api = "https://www.thecocktaildb.com/api/json/v1/1";
const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const unavailable =
  "The cocktail library did not answer. Try again in a moment.";

const app = document.querySelector("#app");
let requestId = 0;

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseRoute() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path, queryString] = raw.split("?");
  const params = new URLSearchParams(queryString || "");
  const parts = path.split("/").filter(Boolean);

  if (parts.length === 0) {
    return { name: "home" };
  }
  if (parts.length === 1 && parts[0] === "random") {
    return { name: "random" };
  }
  if (parts.length === 1 && parts[0] === "search") {
    return { name: "search", query: (params.get("q") || "").trim() };
  }
  if (parts.length === 2 && parts[0] === "letter") {
    return { name: "letter", letter: parts[1] };
  }
  if (parts.length === 2 && parts[0] === "drink") {
    return { name: "drink", id: parts[1] };
  }

  return { name: "missing" };
}

function shapeDrink(drink) {
  const ingredients = [];

  for (let i = 1; i <= 15; i += 1) {
    const name = drink[`strIngredient${i}`];
    const measure = drink[`strMeasure${i}`];
    if (name && name.trim()) {
      ingredients.push({
        name: name.trim(),
        measure: measure ? measure.trim() : "",
      });
    }
  }

  return {
    id: drink.idDrink,
    name: drink.strDrink,
    category: drink.strCategory || "",
    alcoholic: drink.strAlcoholic || "",
    glass: drink.strGlass || "",
    instructions: drink.strInstructions || "",
    image: drink.strDrinkThumb || "",
    ingredients,
  };
}

function shapeSummary(drink) {
  return {
    id: drink.idDrink,
    name: drink.strDrink,
    image: drink.strDrinkThumb || "",
  };
}

async function fetchDrinks(path, params) {
  const url = new URL(`${api}${path}`);
  Object.entries(params || {}).forEach(([key, value]) => {
    url.searchParams.set(key, value);
  });

  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) {
    throw new Error(String(response.status));
  }
  const data = await response.json();
  return Array.isArray(data.drinks) ? data.drinks : [];
}

function header({ query = "", activeLetter = "" } = {}) {
  const letterLinks = letters
    .map((letter) => {
      const current = activeLetter === letter ? ' aria-current="page"' : "";
      return `<a href="#/letter/${letter}"${current}>${letter}</a>`;
    })
    .join("");

  return `<header class="top">
      <a class="brand" href="#/">Last Call</a>
      <p class="tagline">Cocktail recipes, looked up when you ask for them.</p>
      <div class="search-row">
        <form class="search" id="search-form">
          <label class="sr-only" for="q">Cocktail name</label>
          <input id="q" type="search" name="q" value="${escapeHtml(query)}" maxlength="80" placeholder="Margarita, negroni, old fashioned" required>
          <button type="submit">Find</button>
        </form>
        <a class="button ghost" href="#/random">Surprise me</a>
      </div>
      <p class="examples">Try <a href="#/search?q=margarita">margarita</a>, <a href="#/search?q=mojito">mojito</a>, or <a href="#/search?q=negroni">negroni</a>.</p>
      <nav class="letters" aria-label="Browse by first letter">${letterLinks}</nav>
    </header>`;
}

function footer() {
  return `<footer class="foot">
      <p>Recipes come from <a href="https://www.thecocktaildb.com/api.php">TheCocktailDB</a>. This app only reads them.</p>
    </footer>`;
}

function paint(title, body, headerState) {
  document.title = `${title} · Last Call`;
  app.innerHTML = `${header(headerState)}<main>${body}</main>${footer()}`;
  bindChrome();
}

function bindChrome() {
  const form = document.querySelector("#search-form");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = document.querySelector("#q").value.trim();
    if (!query) {
      return;
    }
    location.hash = `#/search?q=${encodeURIComponent(query)}`;
  });
}

function recipeHtml(drink, kicker, another) {
  const pills = [drink.category, drink.alcoholic, drink.glass]
    .filter(Boolean)
    .map((item) => `<span>${escapeHtml(item)}</span>`)
    .join("");
  const ingredients = drink.ingredients
    .map((item) => {
      if (!item.measure) {
        return `<li class="plain"><span>${escapeHtml(item.name)}</span></li>`;
      }
      return `<li><span class="measure">${escapeHtml(item.measure)}</span><span>${escapeHtml(item.name)}</span></li>`;
    })
    .join("");

  return `<article class="recipe">
      ${drink.image ? `<img src="${escapeHtml(drink.image)}" alt="${escapeHtml(drink.name)}">` : ""}
      <div>
        ${kicker ? `<p class="kicker">${escapeHtml(kicker)}</p>` : ""}
        <h1>${escapeHtml(drink.name)}</h1>
        ${pills ? `<p class="pills">${pills}</p>` : ""}
        ${
          ingredients
            ? `<h2>Ingredients</h2><ul class="ingredients">${ingredients}</ul>`
            : ""
        }
        ${
          drink.instructions
            ? `<h2>Method</h2><p class="method">${escapeHtml(drink.instructions)}</p>`
            : ""
        }
        ${another ? `<p class="again"><a class="button" href="#/random">Another drink</a></p>` : ""}
      </div>
    </article>`;
}

function resultsHtml({ heading, error, note, drinks }) {
  const cards = drinks
    .map(
      (drink) => `<li>
        <a class="tile" href="#/drink/${escapeHtml(drink.id)}">
          <img src="${escapeHtml(drink.image)}" alt="" loading="lazy">
          <span>${escapeHtml(drink.name)}</span>
        </a>
      </li>`
    )
    .join("");

  return `${heading ? `<h1 class="page-title">${escapeHtml(heading)}</h1>` : ""}
    ${error ? `<p class="notice" role="alert">${escapeHtml(error)}</p>` : ""}
    ${note ? `<p class="note">${escapeHtml(note)}</p>` : ""}
    ${cards ? `<ul class="grid">${cards}</ul>` : ""}`;
}

function currentRequest() {
  requestId += 1;
  return requestId;
}

function stillCurrent(id) {
  return id === requestId;
}

async function showRandom(featured) {
  const id = currentRequest();
  paint(featured ? "Last Call" : "Another drink", `<p class="note">Pouring a drink…</p>`);

  try {
    const drinks = await fetchDrinks("/random.php");
    if (!stillCurrent(id)) {
      return;
    }
    if (!drinks.length) {
      paint(
        "Last Call",
        `<p class="notice" role="alert">No cocktail came back. Ask again.</p>`,
        {}
      );
      return;
    }
    const drink = shapeDrink(drinks[0]);
    paint(
      drink.name,
      recipeHtml(
        drink,
        featured ? "A drink to start with" : "Poured at random",
        true
      )
    );
  } catch {
    if (!stillCurrent(id)) {
      return;
    }
    paint("Last Call", `<p class="notice" role="alert">${escapeHtml(unavailable)}</p>`);
  }
}

async function showSearch(query) {
  const id = currentRequest();
  paint(
    query || "Search",
    `<h1 class="page-title">Search for "${escapeHtml(query)}"</h1><p class="note">Looking through the library…</p>`,
    { query }
  );

  try {
    const drinks = await fetchDrinks("/search.php", { s: query });
    if (!stillCurrent(id)) {
      return;
    }
    if (drinks.length === 1 && /^\d+$/.test(String(drinks[0].idDrink))) {
      location.hash = `#/drink/${drinks[0].idDrink}`;
      return;
    }
    const cards = drinks.map(shapeSummary).sort((a, b) => a.name.localeCompare(b.name));
    paint(
      query,
      resultsHtml({
        heading: cards.length
          ? `${cards.length} drinks matching "${query}"`
          : `No drink matching "${query}"`,
        drinks: cards,
        error: cards.length
          ? ""
          : `Nothing in the library is named like "${query}". Try a shorter word, or pick a letter.`,
      }),
      { query }
    );
  } catch {
    if (!stillCurrent(id)) {
      return;
    }
    paint(
      "Search",
      resultsHtml({
        heading: `Search for "${query}"`,
        error: unavailable,
        drinks: [],
      }),
      { query }
    );
  }
}

async function showLetter(letter) {
  const label = letter.toUpperCase();
  const id = currentRequest();

  if (!/^[a-z]$/i.test(letter)) {
    paint(
      "Browse",
      resultsHtml({
        heading: "Browse by letter",
        error: "Pick a single letter from A to Z.",
        drinks: [],
      })
    );
    return;
  }

  paint(
    `Letter ${label}`,
    `<h1 class="page-title">Drinks starting with ${escapeHtml(label)}</h1><p class="note">Looking through the library…</p>`,
    { activeLetter: label }
  );

  try {
    const drinks = await fetchDrinks("/search.php", { f: letter.toLowerCase() });
    if (!stillCurrent(id)) {
      return;
    }
    if (drinks.length === 1 && /^\d+$/.test(String(drinks[0].idDrink))) {
      location.hash = `#/drink/${drinks[0].idDrink}`;
      return;
    }
    const cards = drinks.map(shapeSummary).sort((a, b) => a.name.localeCompare(b.name));
    paint(
      `Letter ${label}`,
      resultsHtml({
        heading: cards.length
          ? `${cards.length} drinks starting with ${label}`
          : `No drinks starting with ${label}`,
        drinks: cards,
        note:
          cards.length === 25
            ? "The public library lists at most 25 names for one letter."
            : "",
        error: cards.length
          ? ""
          : `The library has no cocktail starting with ${label}.`,
      }),
      { activeLetter: label }
    );
  } catch {
    if (!stillCurrent(id)) {
      return;
    }
    paint(
      "Browse",
      resultsHtml({
        heading: `Drinks starting with ${label}`,
        error: unavailable,
        drinks: [],
      }),
      { activeLetter: label }
    );
  }
}

async function showDrink(drinkId) {
  const id = currentRequest();

  if (!/^\d+$/.test(drinkId)) {
    paint(
      "Not a recipe",
      `<p class="notice" role="alert">That address is not a cocktail id.</p>`
    );
    return;
  }

  paint("Recipe", `<p class="note">Opening the recipe…</p>`);

  try {
    const drinks = await fetchDrinks("/lookup.php", { i: drinkId });
    if (!stillCurrent(id)) {
      return;
    }
    if (!drinks.length) {
      paint(
        "Not in the library",
        `<p class="notice" role="alert">That cocktail is not in the library.</p>`
      );
      return;
    }
    const drink = shapeDrink(drinks[0]);
    paint(drink.name, recipeHtml(drink, "", false));
  } catch {
    if (!stillCurrent(id)) {
      return;
    }
    paint("Recipe", `<p class="notice" role="alert">${escapeHtml(unavailable)}</p>`);
  }
}

function render() {
  const route = parseRoute();

  if (route.name === "home") {
    showRandom(true);
    return;
  }
  if (route.name === "random") {
    showRandom(false);
    return;
  }
  if (route.name === "search") {
    if (!route.query) {
      showRandom(true);
      return;
    }
    showSearch(route.query);
    return;
  }
  if (route.name === "letter") {
    showLetter(route.letter);
    return;
  }
  if (route.name === "drink") {
    showDrink(route.id);
    return;
  }

  paint(
    "Not found",
    resultsHtml({
      heading: "That page is not on the menu",
      error: "Check the address, or search for a cocktail from the bar above.",
      drinks: [],
    })
  );
}

document.body.addEventListener("click", (event) => {
  const link = event.target.closest("a[href^='#']");
  if (!link) {
    return;
  }
  const next = link.getAttribute("href");
  if (location.hash === next || (next === "#/" && location.hash === "")) {
    event.preventDefault();
    render();
  }
});

window.addEventListener("hashchange", render);
render();
