# Last Call

A small cocktail notebook. Search for a drink by name, browse by the first letter, or ask for a random recipe. The server asks [TheCocktailDB](https://www.thecocktaildb.com/api.php) for the data with Axios and renders it with EJS.

No API key is required. Requests use the public test key, which is the `1` in the API address.

The public test key’s “filter by ingredient” route only returns one drink, so this app does not use it. Search by name and search by first letter return a useful list. A letter list stops at 25 names, which is a limit of that free key.

## Run it

From this folder:

```bash
npm install
npx nodemon index.js
```

Then open http://localhost:3000

`npm start` runs the server once, without restarting when a file changes. `npm run dev` is the same as the nodemon command above.

## Routes

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/` | A random cocktail, or search results when `?q=` is set |
| GET | `/random` | Another random cocktail |
| GET | `/letter/:letter` | Cocktails whose names start with that letter |
| GET | `/drink/:id` | One full recipe |

## Share it

This folder is ready to commit. From here:

```bash
git init
git add .
git commit -m "Add a cocktail recipe finder using TheCocktailDB."
```

Create an empty repository on GitHub, then push with the remote URL GitHub shows you.
