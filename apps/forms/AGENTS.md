# Working on Forms

Read this before changing anything. Forms is an app on the dabberz platform,
which means some of what looks like a missing feature is a deliberate hole
that the platform fills, and filling it yourself breaks the installation.

## What this is

A form builder. Members create forms and read the answers; respondents answer
them. One Go binary, Postgres underneath, HTML templates in `theme/`.

```
main.go         config, startup, the listener
handlers.go     routing. Two muxes: open, and admin behind requireUser
logic.go        questions, conditions, validation
store.go        every query, and the schema
settings.go     reads what the owner chose; re-checks it before it is drawn
portability.go  export and import, which are the same feature twice
mcp.go          the agent surface declared in the manifest
context.go      the person the platform says is making this request
theme/          templates
static/         scripts and styles served to browsers
config/         settings.json: what the owner is allowed to change
checks/run.sh   the gate the platform runs before promoting a change
dabberz.yaml    the manifest: what this app needs from the platform
```

Build: `go build -o forms .` Run: `./forms serve`

## The five things that must not break

### 1. Never implement sign-in

There is no password field, no session table, no login route, and none may be
added. The platform decides who a visitor is and tells this app in a header;
`context.go` is the whole of it.

`requireUser` (`handlers.go`) is how a route becomes members-only. The headers
are only trusted when `DABBERZ_TRUSTED_PROXY=1`, because the platform strips
them from anything inbound and sets them itself — so trusting them without
that flag would let any visitor claim to be anybody.

If you find yourself writing authentication, stop: the change is wrong.

### 2. The open mux is the public internet

`handlers.go` builds two muxes. Everything on `open` is reachable by anyone
who knows the address:

```
GET  /healthz          GET /f/{slug}     POST /f/{slug}      GET /static/
```

Everything else sits behind `open.Handle("/", a.requireUser(admin.ServeHTTP))`.

**Adding a route to `open` publishes it.** Anything that reads or writes
somebody's data belongs on `admin`. If a new endpoint genuinely must be open,
say why in a comment, and expect the check suite to be extended to prove it
cannot leak.

### 3. Export must round-trip

`portability.go` is the promise that a customer can leave. If you add a table
or a column that holds anything a customer would miss, add it to **both** the
export and the import in the same change. An export that silently omits the
new field is worse than no export, because it looks like it worked.

`TestExportRoundTrips` is in the gate for this reason.

### 4. Settings are declared, not invented

The owner can change what `config/settings.json` declares, and nothing else.
The platform renders that declaration, writes the chosen values to the file
named by `DABBERZ_SETTINGS_FILE`, and rewrites it when they change.

Two rules:

- **Re-check every value before it is drawn.** `settings.go` does this
  already. The file is the platform's, but it is still input, and anything
  unexpected falls back to the default rather than reaching a page.
- **Never put a secret in settings.** Secrets are declared in the manifest's
  `secrets:` and arrive in the environment. A setting is visible and editable;
  a credential must not be either.

Adding a setting means editing `config/settings.json`, which is a normal
change and goes through the normal route.

### 5. The gate is not yours to soften

`checks/run.sh` names the tests the platform runs before a change can be
promoted. They are chosen for consequences, not coverage: a form that will not
accept an answer, an answer that is not stored, an export that cannot be
imported, an admin surface that serves without an identity, a health check
that lies.

**A change that edits this file is reported before anyone promotes it**, on
the principle that a result from a gate the change rewrote is not an
independent result. Adding a test is welcome. Removing one, or narrowing the
`-run` filter, needs saying out loud.

## Things that look wrong and are not

**Cross-origin protection on member requests.** `sameOrigin` in `handlers.go`
refuses another site driving a member's browser. The session cookie's
`SameSite` does not help here: until the preview domain is a public suffix,
every other customer's app counts as the same site as this one.

**`neverCached`.** Answers and submissions must not be served from a cache
belonging to somebody else's session.

**The health check returning 503.** `health` answers 503 when the database is
unreachable, deliberately. Answering 200 would have the platform route traffic
to a service that cannot serve it.

**Migrations prefixed `ext_`.** The manifest sets `schema_prefix: ext_` so
anything added later can never collide with a core table.

## What the platform gives this app

Declared in `dabberz.yaml` under `requires:` — a Postgres database, identity,
mail and storage. An app that declares a block the deployment does not provide
is refused at install, with the missing names, rather than started and left to
fail later.

Environment it reads:

```
DATABASE_URL              the installation's own database
DABBERZ_TRUSTED_PROXY=1   set by the platform; makes identity headers trusted
DABBERZ_SETTINGS_FILE     where the owner's chosen settings are written
TURNSTILE_SECRET          optional; without it public forms accept anything
FORMS_DEV_USER            local only: run the admin surface as a fixed person
FORMS_TEST_DATABASE_URL   the test suite's database
PORT                      the port to listen on
```

## Running it locally

```sh
export DATABASE_URL=postgres://...          # a database you do not mind losing
export FORMS_DEV_USER=you@example.com       # stands in for the platform
go build -o forms . && ./forms serve
```

Without `DABBERZ_TRUSTED_PROXY=1` or `FORMS_DEV_USER`, the app starts and
refuses the admin surface — `identityReady()` is false and it says so, rather
than serving members' data to an anonymous visitor.

Tests want a throwaway database in `FORMS_TEST_DATABASE_URL`:

```sh
FORMS_TEST_DATABASE_URL=postgres://... go test ./... -count=1
```

## Before you finish

- `go build ./...` and `go test ./...` both clean.
- A new route is on the right mux, and you can say which and why.
- Anything new that holds customer data is in the export *and* the import.
- No secret reachable from a settings value.
- `checks/run.sh` unchanged, or the change explained.
