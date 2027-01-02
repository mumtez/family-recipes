# Family Recipes

A website for keeping our family's recipes in one place, each one credited to the person it comes from.

**Status:** in progress. Anyone can browse and search the recipes by category and by person, sort them by rating and share a link to one, the admin can sign in with a second step and invite family members, and contributors can add recipes, with links to videos and other pages, and people, as drafts or published. Signed-in family members can comment, rate recipes, keep private favorites, post the meals they had together and ask the admin for new features. Whoever entered a recipe can edit or delete it, add photos to it, and add a photo of its person if there is none. The admin can restore a deleted recipe for 30 days and any earlier version of a recipe, and can edit people.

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

Each container runs without root, cannot write outside its own storage, and starts again by itself after a crash or a restart of the server, unless you stopped it. Only the site and the commands above can reach the database.

If port 3000 is taken, change both `APP_PORT` and `APP_ORIGIN` in `.env`. `docker compose down` stops the site and keeps its data; adding `-v` deletes the data.

## Meals

Everyone with an account has a **Meals** tab beside the recipes. A meal has a day and, if you like, a name, up to 20 recipes from the book with the chef of each, who was there, and up to 10 photos. Everyone who is signed in can see and comment on it; visitors are not told that there are any. Whoever posted a meal can change or delete it, and so can the admin. A deleted meal is gone for good, with its photos and comments.

## Photos

A recipe can have up to 10 photos and a person one. Whoever entered the recipe adds them from its page, and the admin can for every recipe. Once a person has a photo, only whoever added it and the admin can replace or remove it. For a photo from before the site kept who added it, that is only the admin. The site takes JPEG, PNG, WebP and iPhone (HEIC) photos of up to 15 MB. It keeps only fresh copies in three sizes, without the location and other notes that phones put in, and never the original.

The pictures are files in the `photos` volume, mounted at `/photos` in the `app` container; the database holds only their order, captions and file names. So a backup needs both: see [Copies](#copies).

All photos together may take 5000 MB. To change that, set `PHOTO_STORAGE_MB` in `.env` and restart. A photo takes about half a megabyte in its three sizes, and photos of deleted recipes count until the recipe is removed for good. Photos of meals count too.

A new volume gets the right owner by itself. If you mount a folder of the server instead, it must belong to user and group 1000, or the site stops at startup and names `PHOTOS_DIR`.

The `app` container may use 1500 MB of memory, which two large photos at once can need. The decoder for iPhone photos often gets security fixes, so rebuild the image at least once a month with `docker compose build --pull --no-cache app`.

## On a phone's home screen

On an iPhone, open the site in Safari, choose **Share**, then **Add to Home Screen**. It gets an icon named Recipes and opens without browser buttons. That copy keeps its own sign-in, apart from Safari's. It needs a connection, because nothing is stored for offline use.

The icon is drawn in `app/app-icon/app-icon.svg`. After a change, export it again as PNG without transparency: 180 pixels for `app/apple-icon.png`, and 192 and 512 for the two beside the drawing.

## Put it on a server

The site speaks plain HTTP and listens only on the server itself, so it needs a reverse proxy that people reach over HTTPS. The proxy must:

- **Handle HTTPS** and send plain HTTP on to HTTPS. Browsers keep nobody signed in without it. The site tells browsers to use HTTPS for its address for two years.
- **Pass on the real host.** The `Host` header must reach the site as the visitor sent it. If the proxy changes it, `X-Forwarded-Host` must hold the real one.
- **Overwrite one header with the visitor's address**, such as `X-Real-IP`, whatever the visitor sent in it. If several proxies follow each other, it must be the visitor's address and not that of the proxy before.
- **Allow requests of 16 MB**, for photos.

Do not let the proxy log request bodies or cookies. If it can limit how many connections and requests one address may have, switch that on: the site itself limits only sign-ins, codes, comments and photos.

In `.env`, set `APP_ORIGIN` to the address people type, such as `https://recipes.example.com`, and `CLIENT_ADDRESS_HEADER` to the name of that header. The header matters: without it every visitor looks the same, so anyone who types someone's email with five wrong passwords keeps that person out for 15 minutes. Set it only when a proxy overwrites the header, or visitors could forge their address.

Start it with `docker compose up --build -d`.

## Copies

A backup is three things. Without any one of them, something is lost for good:

| What | Without it |
|---|---|
| The database | Everything but the pictures is gone |
| The photos | Recipes have missing pictures |
| `SECRETS_KEY` from `.env`, kept apart from the other two | The admin's authenticator app stops working |

The copies hold emails, comments and password hashes, so keep them as safe as the site. Stop the site first, so that the two belong together:

```sh
docker compose stop app
docker compose exec -T db pg_dump -U postgres --format=custom recipes > recipes.dump
docker compose run --rm --no-deps -T app tar -C /photos -c . > photos.tar
docker compose start app
```

To put them back, replacing everything the site has now:

```sh
docker compose stop app
docker compose exec -T db pg_restore -U postgres --clean --create --exit-on-error -d postgres < recipes.dump
docker compose run --rm --no-deps -T app sh -c 'rm -f /photos/* && tar -C /photos -x' < photos.tar
docker compose up --build -d
```

On a new server, run `npm run setup`, put the old `SECRETS_KEY` in `.env` and start the site once before you do this. Passwords, roles and disabled accounts are again as they were on the day of the copy, so repeat what you changed since.

## Update, and go back

Always make both copies first, and note the version you have, with `git rev-parse HEAD`. Then:

```sh
git pull
npm run setup                 # adds new settings to .env, and changes none
docker compose up --build -d  # updates the database, then starts the new site
docker compose ps -a          # migrate must say "Exited (0)", and app "Up"
```

If a change to the database fails, it is undone and the site does not start. Go back as below.

**Going back does not undo changes to the database.** There is no command for that. Get the old code with `git checkout` and the version you noted, then choose:

- **Put the copies back**, with the commands above. This always works, and loses whatever people added since the update. If the version you go back to had no photos yet, leave out the line for them.
- **Keep the database as it is**, with only `docker compose up --build -d`. Nothing is lost, but it works only if the update did no more than add things to the database, and the old version ignores what it does not know. Read the new files in `db/migrations/` first: if one drops, renames or restricts something, put the copies back.

Both were tried with the version from before photos and earlier versions of recipes. With the newer database, the old site worked: people could sign in, read, comment, and add and delete recipes. Photos and earlier versions were not shown, and were there again after the next update.

## The admin's second step

The admin signs in with a password and a 6-digit code from an authenticator app. Until that is set up, an admin account can do nothing that only an admin may do.

**Set it up.** Sign in, choose **Start**, scan the code with an authenticator app, and type the 6 digits the app shows. Do this right after making the account: until then, the password alone is enough to set it up. Until it is done, **Finish sign-in setup** at the top of every page opens it again. Afterwards it is **Sign-in security** on the **Accounts** page.

**Recovery codes.** You then get ten recovery codes, shown only once. Keep them away from your phone. Each one signs you in once in place of a code from the app: choose **I do not have my phone** after giving your password. The **Sign-in security** page says how many are left and makes ten new ones, which cancels the old ones. That needs a code from the app.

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

To change the site, read `AGENTS.md` first: every change is a reviewed pull request into `integration/recipes-v1`. Code conventions are in `CODING_STANDARDS.md`. The fonts are under the SIL Open Font License; the licences are in `app/fonts/`.
