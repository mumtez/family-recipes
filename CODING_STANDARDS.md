# Coding standards

Names follow `GLOSSARY.md`. Add files of your own rather than growing shared ones, and add nothing that no page needs yet.

## Where things live

| What | Where |
|---|---|
| Pages, with their own CSS module, components and `actions.ts` beside them | `app/<address>/` |
| SQL, one file per subject, returning camelCase objects | `lib/queries/<subject>.ts` |
| Every rule about who may see or do what | `lib/permissions.ts` |
| Checks on what people type, one file per form (zod) | `lib/validation/<form>.ts` |
| Rules for text that people type | `lib/validation/text.ts` |
| Fields that several forms share, and the rules for a new account or password | `lib/validation/fields.ts`, `new-account.ts` |
| The shared origin check, which `proxy.ts` runs on every change but photos, whose handlers call it | `lib/origin.ts` |
| The recipe form, and what reads, checks and saves it for each page that uses it | `app/(book)/recipes/recipe-form.tsx`, `save-recipe.ts`, `lib/validation/recipe.ts` |
| Reading a recipe's links, which are lines of text until `readLink()` has checked them | `lib/recipe-links.ts` |
| Changing a recipe, its earlier versions, and restoring one | `lib/queries/recipe-versions.ts` |
| Who is signed in (`currentViewer()`), and starting and ending sessions | `lib/session.ts` |
| Checking an email and password | `lib/sign-in.ts` |
| A right password that still owes a code, which gives no access | `lib/pending-sign-in.ts` |
| Authenticator codes and recovery codes | `lib/second-step.ts` |
| Encrypting the few secrets that must be readable again | `lib/secrets.ts` |
| Invite and reset links, and the form behind them | `lib/links.ts`, `app/choose-password.tsx` |
| The gate for everything under `/admin` | `app/admin/gate.ts` |
| Deleting, restoring and removing recipes for good, and the daily run that does the last | `lib/queries/trash.ts`, `lib/empty-trash.ts` |
| Checking and resizing an uploaded photo, and saving it: its files and its row, or neither | `lib/make-photo.ts`, `lib/add-photo.ts` |
| Sizes, limits and problems of photos | `lib/photo-rules.ts` |
| How long the trash keeps a recipe | `lib/trash-rules.ts` |
| The form that sends photos, what receives them, and how a page shows one | `app/(book)/photos/` |
| The only addresses that serve photos: those of recipes and people, and those of meals | `app/photos/[id]/[size]/route.ts`, `app/photos/meals/[id]/[size]/route.ts` |
| The form of a meal, and what checks and saves it for each page that uses it | `app/meals/meal-form.tsx`, `save-meal.ts`, `lib/validation/meal.ts` |
| The comments on a recipe or a meal, as a page shows them, and what their actions share | `comment-section.tsx` and `writing.ts` in `app/(book)/recipes/[id]/comments/` |
| The tabs for recipes and meals | `app/site-tabs.tsx` |
| Rate limits, stored in the database, and the visitor's address for them | `lib/rate-limit.ts`, `lib/client-address.ts` |
| Required settings, checked at startup | `lib/settings.ts` |
| Schema changes: `NN0_short_name.sql`, then `NN1_`, `NN2_` and so on, `NN` being the ticket. Never edit one that is merged | `db/migrations/` |
| Commands run on the server | `db/`, `scripts/` |

Import from `lib` as `#lib/name.ts`, with the extension, so Node can run the same files directly.

## Rules

- **Queries:** only `lib/queries/` holds SQL. Values are always parameters. Queries do not decide permissions; callers pass in what the permissions module allows. Changes that belong together go in one `transaction()`. Lock the account's row first, so that two of them cannot block each other.
- **Changing a recipe's text:** only through `lib/queries/recipe-versions.ts`, which keeps the version before and refuses a change that started from an older one.
- **Changing a person:** only through `changePerson()`, which refuses a change that started from an older version.
- **Permissions:** pages, actions and handlers ask `lib/permissions.ts` and never compare roles or statuses themselves. Hiding a button is not a check. What someone may not know about is a 404, not a 403. `proxy.ts` never decides permissions.
- **Admin pages:** every page, title and action under `app/admin/` calls `requireAdmin()` first, with its rule from the permissions module if it is not about accounts. A layout is not a check.
- **Changes:** every Server Action and every Route Handler that changes something does these in order: permission check, validation, query. `proxy.ts` has already refused anything from another site with a 403, so never narrow its matcher: only two things are outside it: Next's own files under `_next/static/`, which nothing can change, and the three addresses that receive photos, because Next keeps every request that passes through it in memory. Those three call `refuseOtherSites()` first. GET requests change nothing.
- **Sessions:** only `startSession()` signs anyone in, after everything the account must prove is proven. Give it the stored password hash that was checked: it starts nothing if that has changed since, and then returns false. Whatever is added for a proven password calls `holdAccount()` first, in the same transaction. Whatever changes an account's role, access or password ends its sessions and pending sign-ins in the same transaction, with `endSignIns()`. Hold a half-finished sign-in in a record of its own, never in a session.
- **Rate limits:** call `takeAttempt()` before the costly or guessable work, and `giveBackAttempt()` after a success if only failures should count. Every limit ends by itself, and one stranger must not be able to use up someone else's.
- **People:** to a visitor, a person exists only once a recipe of theirs is published. Pass `canSeeEveryPerson()` to the queries for people.
- **Deleted recipes:** the database hides them from every query except those that run in `withTrash()` from `lib/queries/trash.ts`. Nothing hides what belongs to a recipe, such as a comment, so join `recipes` when you look it up by its own number. Add new pages and forms to the lists in `tests/http/deleted-recipe.test.ts`. The tests connect as the owner, who sees everything.
- **Photos:** after deleting photos, or recipes, people or meals that may have some, call `removeLoosePhotoFiles()` once it is committed. The database lists their files as the rows go. Never delete a photo's files yourself.
- **Meals:** every page, title, action and handler about meals asks `canSeeMeals()` or `canChangeMeal()`, and to visitors none of them exist. Look up a meal's recipes through `recipes`, which hides those in the trash.
- **After a change** to recipes or people, call `revalidatePath("/", "layout")`: the contents beside every page show them.
- **Forms:** use `useActionState`, and return what was typed (never a password) with the problem, so forms also work before scripts load. A form with nothing to type, and nothing that can go wrong that its page could show, may be a plain action.
- **Input:** treat addresses, forms and files as hostile, and check them on the server with `safeParse(Object.fromEntries(formData))`. Store plain text and let React escape it.
- **Styles:** no `style` attributes, inline scripts or outside addresses; the Content Security Policy blocks them. Use a CSS module and the colours in `app/globals.css`. If a feature needs a wider policy, widen one directive in `proxy.ts` and say why.
- **Links inside the book** use `CurrentLink`, which keeps the search and filters in the address.
- **Text people typed** gets `dir="auto"`. Arabic-only fields get `lang="ar" dir="rtl"`. Use logical CSS such as `padding-inline-start`.
- **Controls** are at least 44 pixels high, work by keyboard and have visible labels.
- **Secrets** come from the environment. Never log values, tokens or passwords.
- **Dependencies** are pinned to exact versions, and images and GitHub Actions to a digest or commit. Debian packages are not pinned: old versions leave Debian's archive, and the build would fail.
- **Comments** say why, not what.

## Tests

- Test the running site: `tests/http/` with `request()`, and `tests/browser/` for what only a browser can show. No unit tests and no mocks.
- Name a test after what a person can see or do. Check the response, and ask the database only when no page shows the result.
- Set up rows with `tests/support/data.ts`. All tests share one database, so each makes its own rows with `unique()` names and never empties a table.
- Send forms with `submitForm(page, button, fields)` from `tests/support/forms.ts`. It works for actions and handlers.
- Fill in the recipe form with `tests/support/recipe-form.ts`, which also reads back what it holds and its problems.
- Act as a role with `signInAs(role)` from `tests/support/accounts.ts`, and send the `headers` it returns. In browser tests use `signInBrowser(page, role)`, or `becomeAdmin(page)` for an admin with powers.
- `signInAs("admin")` gives only a password, so that admin has no powers yet. `adminWithSecondStep()` from `tests/support/second-step.ts` has them.
- Make pictures with `tests/support/pictures.ts` and send them with `tests/support/photos.ts`. `startSecondSite()` shares the photo files unless given a folder of its own.
- Run a server command with `runTool()` from `tests/support/tools.ts`.
- To act as another address, send `X-Real-IP`, which the test site trusts.
- For expiry, change stored times through `db`. The site has no fake clock.
- Each role, visitors included, gets a test for each action, sent straight to the server. Add every new page, action and handler to the tables in `tests/http/every-role.test.ts`, which fails until you do.
