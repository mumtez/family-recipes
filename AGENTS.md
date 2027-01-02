# Working on this repository

For every coding agent and person who changes this site. `CLAUDE.md` loads this file too.

The site is a family's recipe book: Next.js, TypeScript and PostgreSQL, run with Docker Compose. `README.md` says what it does and how to run it. Issue #1 is the full spec.

## The two things to know first

1. **Start from `integration/recipes-v1`, not `main`.** All the code is there. `main` holds only early documents.
2. **Whatever is merged into `integration/recipes-v1` goes live by itself** once its `test` check passes. Real people use the site and its database holds their recipes. So every change is a pull request, and nobody pushes to that branch or to `main`.

## From idea to live

1. Look at the open issues and pull requests, so that two people do not build the same thing. For anything bigger than a small fix, open an issue first and say what you plan.
2. Make a branch in this repository, not a fork, because the checks run only on branches here:

   ```sh
   git fetch origin
   git switch -c feature/short-name origin/integration/recipes-v1
   ```

3. Read `CODING_STANDARDS.md` and `GLOSSARY.md` before you write code. The standards are rules, most of all those on permissions, queries, sessions and deleted recipes.
4. Build it, with tests. Keep one pull request to one subject.
5. Run `npm run typecheck`, `npm run lint` and `npm test`. The tests need Docker running. Look at changed pages at phone and desktop width.
6. Push the branch and open a pull request **into `integration/recipes-v1`**:

   ```sh
   gh pr create --base integration/recipes-v1
   ```

   Fill in the template in `.github/pull_request_template.md`. Say what you did not test.
7. Stop there. **Do not merge it, turn on auto-merge, or approve it, even if GitHub lets you.** The owner's Claude reviews every pull request, and it is merged from the owner's side after that.
8. Answer the review with new commits on the same branch. If `integration/recipes-v1` has moved and conflicts, merge it into your branch. Do not force-push once a review has started.

Never change the repository's settings, rules, collaborators or secrets, and never skip, weaken or delete a test to make the check pass.

## What can break the live site

An update is applied without anyone watching, to a database with real recipes in it. So:

- **Database changes only add things.** No dropping, renaming or narrowing, and no new required column on an existing table. The version before yours must still work on the changed database, because that is how an update is undone. If you need more than that, ask in an issue first.
- **Never edit a migration that is merged.** Name a new one as `CODING_STANDARDS.md` says, with a number above every merged one and every one in an open pull request.
- **Avoid new settings.** Nobody fills in `.env` on the server by itself: a missing required setting stops the update, and an optional one goes live empty. If you cannot avoid one, give it a safe default, add it to `.env.example`, and put it at the top of the pull request.
- **The running site cannot reach the internet.** No outside APIs, email, fonts, scripts or analytics.
- **Leave alone** the networks, ports, volumes and PostgreSQL version in `compose.yaml`, unless the owner asked for that change.

## This repository is public

- Never commit or write in an issue, pull request, comment, commit message or screenshot: passwords, keys, server or network details, email addresses, surnames, or real recipes and family stories. The family name in the site's own heading is the one exception.
- Use made-up people and recipes in tests and screenshots. `db/sample-data.ts` has some.
- `private/` is the owner's own folder and is not in your copy. You do not need it. If something seems to be missing, ask in the issue.
- Set Git to your GitHub `noreply` address, so that commits do not publish your email.

## What the review checks

Check these yourself first:

- It does what the description says, and nothing else.
- The server checks every permission, and each new page, action and handler is in `tests/http/every-role.test.ts`.
- The rules in `CODING_STANDARDS.md` and the limits above are kept.
- There are tests for what changed, and the `test` check is green on the last commit.
- It works on a phone, by keyboard, and with Arabic text.
- Nothing private is in the files or the history of the branch.
- New dependencies are needed, well known and pinned.
- `README.md` and `GLOSSARY.md` still tell the truth.
