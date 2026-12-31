# Security review

Done on 2026-12-30, before the first release, on the site as Docker Compose starts it. It covers the application and its containers. The server, the network and the reverse proxy are outside it; what they must do is in the [README](../README.md#put-it-on-a-server).

"Tried" means done against running containers. "Tested" means that the test suite repeats it on every change.

## Found and fixed

| Severity | What was wrong | What changed |
|---|---|---|
| High | Anyone could stop the site by sending many large requests at once. Next kept up to 16 MB of each in memory, before knowing who sent it, until the container ran out. | It now keeps at most 1.1 MB. Photos, the only large requests, go around that step, and are read only after the sender's rights are checked. Tested. |
| Medium | A sign-in with the old password that was under way during a password reset could start a session that outlived the reset. The same went for the admin's second step, and for switching that step off on the server. The moment was very short, but it was real. | A session starts only if the password that was checked is still the account's password, decided while the account is locked. Tested in each order that went wrong. |
| Low | Setting up the second step during a password reset could make the two wait for each other, and one failed with an error. | Both lock the account first. Tested. |
| Low | The containers had more rights than they needed: a writable system, and a database container that started as root on the same network as the site's port. | See "Containers". |
| Low | npm was in the finished images. The site never uses it, and its own packages had known problems. | It is removed. |
| Low | The site's database account could connect to PostgreSQL's own, empty databases. | A new database refuses that. |
| Low | Logs could grow until the disk was full, and the site stayed down after a restart of the server. | Logs are limited to 50 MB for each container, and the site starts again by itself. |

## Who may do what

`tests/http/every-role.test.ts` sends every action and opens every page as a visitor, a member, the contributor who entered the recipe, another contributor, an admin with only a password, and an admin with the second step. An admin with only a password can do no more than a visitor, apart from setting up the second step. The test fails when someone adds a page, action or handler without saying who may use it.

## Requests from other sites

- A change must carry this site's own `Origin`, or `Sec-Fetch-Site: same-origin` when there is no `Origin`. Without both it is refused. The comparison is with `APP_ORIGIN`, so forged `Host`, `X-Forwarded-Host` and `X-Forwarded-Proto` headers make no difference. Tested.
- `proxy.ts` makes this check for every address except the built scripts and styles, which accept no changes, and the two addresses that receive photos, which make it themselves. Encoded, doubled and mixed-case forms of those addresses, and the internal headers that skipped such checks in older versions of Next, did not get past it. Tried.
- Links and redirects never contain a host from the request. Tried.

## Signing in

- **Limits:** failed sign-ins count for each email with each address, each address, and each email. The address comes only from the header named in `CLIENT_ADDRESS_HEADER`. Of several values the last counts, which is the one the nearest proxy added. Any other header, and anything that is not an address, is ignored. Tested.
- **Links and codes:** of several requests that arrive together with the same invite, reset link, app code or recovery code, exactly one succeeds. Tested.
- **Storage:** passwords are hashed with Argon2id. Sessions, links and recovery codes are stored only as hashes, and the authenticator secret is encrypted with a key that is not in the database.
- **Cookies:** `__Host-` names, `HttpOnly`, `Secure` and `SameSite=Lax`. Tested.

## Photos

- Only JPEG, PNG, WebP and HEIC are taken, judged by content. The site keeps fresh copies made from the pixels, so a file that is also a web page, and notes such as the location, do not survive. Tested.
- The number of pixels is checked before anything is unpacked. A 1.5 MB file that unpacks to 1.5 GB of notes had no effect on memory. Tried.
- Six uploads are received at once and two are unpacked at once; others are asked to try again. Eight people sending 50-megapixel photos together used 794 MB at most, of the 1500 MB allowed, in JPEG and HEIC. Tried.
- HEIC photos are read by a separate program with limits on time, memory and output, and without the site's secrets.

## Pages, errors and logs

- Every page has a Content Security Policy with a new nonce and nothing from outside. Every page and file is sent with `nosniff`, `X-Frame-Options`, HSTS and `noindex`. Tested. The answers without these headers are redirects within the site and a plain "Internal Server Error" for an address that cannot be decoded.
- `/_next/image` answers 404 and logs nothing. Tried.
- When the database is down, visitors see a general error page with a number and no details. Tried.
- The site's log of a whole test run held no password, email, cookie or database address. Error entries can name a table or a column.

## Containers

Checked on running containers, for the site and the database alike:

- They run as an ordinary user, with no Linux capabilities, and cannot gain any.
- Their system is read-only. The site can write to the photos and to a temporary folder in memory, and the database to its data and its temporary folders.
- The database has no published port, and is on a network of its own that leads nowhere else. Only the site and the server commands share it. A container on the site's other network could not reach it.
- The site's database account can read and write rows. It could not create or empty tables, switch off the rule that hides deleted recipes, read the record of migrations, or read or write files.

## Dependencies and images

- `npm audit` found nothing.
- The images were scanned with Trivy 0.77.0. No finding rated high or critical has a fix that the pinned images lack, apart from a helper program in the PostgreSQL image that is no longer run. The others are in Debian packages, in parts that the site does not call.
- Alerts for npm packages are on. They do not cover Debian packages, so rebuild at least once a month, and watch [Next's own advisories](https://github.com/vercel/next.js/security/advisories), which can appear there first.

To scan again:

```sh
docker compose build --pull
docker save "$(docker compose images -q app)" -o app.tar
docker run --rm -v "$PWD/app.tar:/app.tar:ro" aquasec/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36 image --input /app.tar --severity HIGH,CRITICAL
```
