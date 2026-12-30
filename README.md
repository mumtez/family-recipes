# Family Recipes

A website for keeping our family's recipes in one place, each one credited to the person it comes from.

**Status:** in progress. Anyone can browse and search the recipes by category and by person, and the admin can sign in.

## Run it on your computer

You need Docker and Node 26.

```sh
npm run setup              # once: creates .env with random local passwords
docker compose up --build  # starts the database and the site
```

Open http://localhost:3000. To add made-up people and recipes to the empty site, run this in a second terminal:

```sh
docker compose run --rm migrate node db/sample-data.ts
```

To make an admin account, run this and answer its questions. There is no sign-up page.

```sh
docker compose run --rm create-admin
```

Sign in with Chrome, Edge or Firefox: Safari does not keep secure cookies from a local address without HTTPS.

If port 3000 is taken, change both `APP_PORT` and `APP_ORIGIN` in `.env`. `docker compose down` stops the site and keeps its data; adding `-v` deletes the data.

## Tests

```sh
npm ci
npx playwright install --only-shell chromium
npm run typecheck
npm run lint
npm test                                  # everything
npm test -- tests/http/recipe.test.ts     # only the files named
```

`npm test` builds the site, starts it with a temporary database, and removes both afterwards. Browser tests leave screenshots at phone and desktop size in `test-results/`.

Code conventions are in `CODING_STANDARDS.md`. The fonts are under the SIL Open Font License; the licences are in `app/fonts/`.
