import express from "express";
import axios from "axios";

// Last Call looks up cocktail recipes on TheCocktailDB and renders them.
// The public test key is the "1" in the base URL. It needs no account.
// On that key, filter.php?i=gin returns a single drink, so this app
// searches by name and by first letter instead. Those routes return a list.

const app = express();
const port = process.env.PORT || 3000;

// A stalled request should fail the page, not leave the browser waiting.
const api = axios.create({
  baseURL: "https://www.thecocktaildb.com/api/json/v1/1",
  timeout: 8000,
});

const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const unavailable =
  "The cocktail library did not answer. Try again in a moment.";

app.set("view engine", "ejs");
app.use(express.static("public"));

// The API stores up to 15 ingredients as strIngredient1 / strMeasure1, and so on.
// Fold the filled pairs into one list and drop the empty slots.
function shapeDrink(drink) {
  const ingredients = [];

  for (let i = 1; i <= 15; i++) {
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

// List pages only need enough to draw a card and link to the full recipe.
function shapeSummary(drink) {
  return {
    id: drink.idDrink,
    name: drink.strDrink,
    image: drink.strDrinkThumb || "",
  };
}

function byName(a, b) {
  return a.name.localeCompare(b.name);
}

// Missing matches come back as null, or sometimes as the string "no data found".
// Both become an empty list so the routes can share one empty-state path.
async function fetchDrinks(path, params) {
  const result = await api.get(path, { params });
  const drinks = result.data && result.data.drinks;
  return Array.isArray(drinks) ? drinks : [];
}

function logApiError(error) {
  if (error.response) {
    console.error("TheCocktailDB responded with", error.response.status);
  } else {
    console.error("TheCocktailDB request failed:", error.message);
  }
}

// Every page shares the alphabet nav. Defaults keep a missing field from
// crashing the template when a route is rendering an error.
function view(res, status, template, data) {
  res.status(status).render(template, {
    letters,
    query: "",
    activeLetter: "",
    error: null,
    note: "",
    drink: null,
    drinks: [],
    kicker: "",
    another: false,
    heading: "",
    title: "Last Call",
    ...data,
  });
}

// One match is more useful as a recipe page than as a grid of one card.
function singleDrinkPath(drinks) {
  if (drinks.length !== 1) {
    return null;
  }

  const id = String(drinks[0].idDrink);
  return /^\d+$/.test(id) ? `/drink/${id}` : null;
}

async function renderRandom(res, featured) {
  try {
    const drinks = await fetchDrinks("/random.php");

    if (!drinks.length) {
      return view(res, 404, "drink.ejs", {
        title: "Last Call",
        another: true,
        error: "No cocktail came back. Ask again.",
      });
    }

    const drink = shapeDrink(drinks[0]);
    view(res, 200, "drink.ejs", {
      title: drink.name,
      drink,
      kicker: featured ? "A drink to start with" : "Poured at random",
      another: true,
    });
  } catch (error) {
    logApiError(error);
    view(res, 502, "drink.ejs", {
      title: "Last Call",
      another: true,
      error: unavailable,
    });
  }
}

app.get("/", async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";

  // Opening the site with no search still shows a real recipe.
  if (!query) {
    return renderRandom(res, true);
  }

  try {
    const drinks = await fetchDrinks("/search.php", { s: query });
    const solo = singleDrinkPath(drinks);
    if (solo) {
      return res.redirect(solo);
    }

    const cards = drinks.map(shapeSummary).sort(byName);
    view(res, 200, "results.ejs", {
      title: query,
      query,
      heading: cards.length
        ? `${cards.length} drinks matching "${query}"`
        : `No drink matching "${query}"`,
      drinks: cards,
      error: cards.length
        ? null
        : `Nothing in the library is named like "${query}". Try a shorter word, or pick a letter.`,
    });
  } catch (error) {
    logApiError(error);
    view(res, 502, "results.ejs", {
      title: "Search",
      query,
      heading: `Search for "${query}"`,
      error: unavailable,
    });
  }
});

app.get("/random", (req, res) => {
  renderRandom(res, false);
});

app.get("/letter/:letter", async (req, res) => {
  const letter = String(req.params.letter || "").toLowerCase();

  if (!/^[a-z]$/.test(letter)) {
    return view(res, 400, "results.ejs", {
      title: "Browse",
      heading: "Browse by letter",
      error: "Pick a single letter from A to Z.",
    });
  }

  const label = letter.toUpperCase();

  try {
    const drinks = await fetchDrinks("/search.php", { f: letter });
    const solo = singleDrinkPath(drinks);
    if (solo) {
      return res.redirect(solo);
    }

    const cards = drinks.map(shapeSummary).sort(byName);
    view(res, 200, "results.ejs", {
      title: `Letter ${label}`,
      activeLetter: label,
      heading: cards.length
        ? `${cards.length} drinks starting with ${label}`
        : `No drinks starting with ${label}`,
      drinks: cards,
      // The free key caps a letter search at 25, so a full page is not the whole alphabet.
      note:
        cards.length === 25
          ? "The public library lists at most 25 names for one letter."
          : "",
      error: cards.length
        ? null
        : `The library has no cocktail starting with ${label}.`,
    });
  } catch (error) {
    logApiError(error);
    view(res, 502, "results.ejs", {
      title: "Browse",
      activeLetter: label,
      heading: `Drinks starting with ${label}`,
      error: unavailable,
    });
  }
});

app.get("/drink/:id", async (req, res) => {
  const id = req.params.id;

  // Ids in this API are numbers. Anything else is a bad address, not a failed lookup.
  if (!/^\d+$/.test(id)) {
    return view(res, 400, "drink.ejs", {
      title: "Not a recipe",
      error: "That address is not a cocktail id.",
    });
  }

  try {
    const drinks = await fetchDrinks("/lookup.php", { i: id });

    if (!drinks.length) {
      return view(res, 404, "drink.ejs", {
        title: "Not in the library",
        error: "That cocktail is not in the library.",
      });
    }

    const drink = shapeDrink(drinks[0]);
    view(res, 200, "drink.ejs", {
      title: drink.name,
      drink,
    });
  } catch (error) {
    logApiError(error);
    view(res, 502, "drink.ejs", {
      title: "Recipe",
      error: unavailable,
    });
  }
});

app.use((req, res) => {
  view(res, 404, "results.ejs", {
    title: "Not found",
    heading: "That page is not on the menu",
    error: "Check the address, or search for a cocktail from the bar above.",
  });
});

app.listen(port, () => {
  console.log(`Last Call is running at http://localhost:${port}`);
});
