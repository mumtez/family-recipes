# Family Recipes

A website for keeping our family's recipes in one place, each one credited to the person it comes from.

**Status:** in progress. Anyone can browse and search the recipes by category and by person, the admin can sign in with a second step and invite family members, and contributors can add recipes and people, as drafts or published. Signed-in family members can comment, rate recipes and keep private favorites. Whoever entered a recipe can edit or delete it, and add photos to it and to its person's page. The admin can restore a deleted recipe for 30 days and any earlier version of a recipe, and can edit people.

## Run it on your computer

You need Docker and Node 26.

```sh
npm run setup              # creates .env with random local secrets, or adds new ones to an older .env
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

The admin invites everyone else on the site, under **Accounts**. That page also makes password reset links, changes roles and disables accounts. The site sends no email: copy each link and send it yourself. An invite works once, for 7 days; a reset link works once, for 1 hour.

A deleted recipe waits in the **Trash**, which the admin opens from the contents. The site removes it for good after 30 days: it checks when it starts and then once a day.

An admin who is locked out can get a reset link on the server. This asks for the account's email and prints the link:

```sh
docker compose run --rm create-reset-link
```

Sign in with Chrome, Edge or Firefox: Safari does not keep secure cookies from a local address without HTTPS.

If port 3000 is taken, change both `APP_PORT` and `APP_ORIGIN` in `.env`. `docker compose down` stops the site and keeps its data; adding `-v` deletes the data.

## Photos

A recipe can have up to 10 photos and a person one. Whoever entered the recipe adds them from its page, and the admin can for every recipe. The site takes JPEG, PNG, WebP and iPhone (HEIC) photos of up to 15 MB. It keeps only fresh copies in three sizes, without the location and other notes that phones put in, and never the original.

**Back up the photos together with the database.** The pictures are files in the `photos` volume, mounted at `/photos` in the `app` container; the database holds only their order, captions and file names. A backup needs both volumes, and restoring only one leaves recipes with missing photos, or files that nothing refers to.

All photos together may take 5000 MB. To change that, set `PHOTO_STORAGE_MB` in `.env` and restart. A photo takes about half a megabyte in its three sizes, and photos of deleted recipes count until the recipe is removed for good.

A new volume gets the right owner by itself. If you mount a folder of the server instead, it must belong to user and group 1000, or the site stops at startup and names `PHOTOS_DIR`.

A proxy in front of the site must let requests of 16 MB through. The `app` container may use 1500 MB of memory, which two large photos at once can need. The decoder for iPhone photos often gets security fixes, so rebuild the image at least once a month with `docker compose build --pull --no-cache app`.

## The admin's second step

The admin signs in with a password and a 6-digit code from an authenticator app. Until that is set up, an admin account can do nothing that only an admin may do.

**Set it up.** Sign in, choose **Start**, scan the code with an authenticator app, and type the 6 digits the app shows. Do this right after making the account: until then, the password alone is enough to set it up. **Second step**, at the top of every page, opens it again.

**Recovery codes.** You then get ten recovery codes, shown only once. Keep them away from your phone. Each one signs you in once in place of a code from the app: choose **I do not have my phone** after giving your password. The **Second step** page says how many are left and makes ten new ones, which cancels the old ones. That needs a code from the app.

**If the phone and the recovery codes are both lost**, run this on the server and give the admin's email:

```sh
docker compose run --rm switch-off-second-step
```

It switches the second step off and signs that account out everywhere. Sign in with the password at once and set it up again. Use it too when you have recovery codes but a new phone, because an account has one app at a time.

**`SECRETS_KEY`** in `.env` encrypts what the app and the site share. Keep a copy somewhere safe, apart from the database's backups. If it is lost or changed, codes from the app stop working and only recovery codes still sign you in. To mend it, delete the `SECRETS_KEY` line from `.env`, run `npm run setup` for a new key, restart the site with `docker compose up --build`, then run the command above and set the second step up again. Nothing else on the site depends on this key.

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
