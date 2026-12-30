# Coding standards

Names follow `GLOSSARY.md`. Add files of your own rather than growing shared ones, and add nothing that no page needs yet.

## Where things live

| What | Where |
|---|---|
| Pages, with their own CSS module, components and `actions.ts` beside them | `app/<address>/` |
| SQL, one file per subject, returning camelCase objects | `lib/queries/<subject>.ts` |
| Every rule about who may see or do what | `lib/permissions.ts` |
| Checks on what people type, one file per form (zod) | `lib/validation/<form>.ts` |
| The shared origin check | `lib/origin.ts` |
| Required settings, checked at startup | `lib/settings.ts` |
| Schema changes: `NN0_short_name.sql`, `NN` being the ticket. Never edit one that is merged | `db/migrations/` |
| Commands run on the server | `db/`, `scripts/` |

Import from `lib` as `#lib/name.ts`, with the extension, so Node can run the same files directly.

## Rules

- **Queries:** only `lib/queries/` holds SQL. Values are always parameters. Queries do not decide permissions; callers pass in what the permissions module allows.
- **Permissions:** pages, actions and handlers ask `lib/permissions.ts` and never compare roles or statuses themselves. Hiding a button is not a check. What someone may not know about is a 404, not a 403. `proxy.ts` never decides permissions.
- **Changes:** every Server Action and every Route Handler that changes something does these in order: origin check, permission check, validation, query. GET requests change nothing.
- **Input:** treat addresses, forms and files as hostile, and check them on the server. Store plain text and let React escape it.
- **Styles:** no `style` attributes, inline scripts or outside addresses; the Content Security Policy blocks them. Use a CSS module and the colours in `app/globals.css`. If a feature needs a wider policy, widen one directive in `proxy.ts` and say why.
- **Links inside the book** use `CurrentLink`, which keeps the search and filters in the address.
- **Text people typed** gets `dir="auto"`. Arabic-only fields get `lang="ar" dir="rtl"`. Use logical CSS such as `padding-inline-start`.
- **Controls** are at least 44 pixels high, work by keyboard and have visible labels.
- **Secrets** come from the environment. Never log values, tokens or passwords.
- **Dependencies** are pinned to exact versions, and images and GitHub Actions to a digest or commit.
- **Comments** say why, not what.

## Tests

- Test the running site: `tests/http/` with `request()`, and `tests/browser/` for what only a browser can show. No unit tests and no mocks.
- Name a test after what a person can see or do. Check the response, not the database.
- Set up rows with `tests/support/data.ts`. All tests share one database, so each makes its own rows with `unique()` names and never empties a table.
- For expiry, change stored times through `db`. The site has no fake clock.
- Each role, visitors included, gets a test for each action, sent straight to the server.
