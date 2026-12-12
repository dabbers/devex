# Inbound events

Scoping the webhook block, and a finding that makes the first job smaller
than it looked.

## The signup app does not need a webhook block

The idea was that dabberz's own email signup should be the first app running
on dabberz, and that this needs a block for receiving external events. The
second half turns out not to be true.

`apps/forms/handlers.go` already registers `POST /f/{slug}` on the **open**
mux — a public form submission endpoint, outside `requireUser`, which is
exactly the shape a signup needs. The marketing site's form points its
`action` at an installed Forms app and the submissions land in a database
that is already ours.

So the first app needs no new platform capability at all. What it needs is:

1. **Forms installed on dbz-alpha.** Blocked today: the manifest declares
   `mail: true` and `storage: true`, `dbz-alpha.yaml` has both empty, and an
   app that declares a block the deployment lacks is refused at install.
2. **The form's `action` pointed at the installation**, and a decision about
   the response: a plain cross-origin form POST works without CORS but
   navigates the browser to whatever the app returns, so either the app
   redirects back or the page submits with `fetch` and the app allows the
   origin.

**Correction.** An earlier version of this document, and of `EJECT.md` and
`IDENTITY.md`, said mail and storage were declared, checked and then never
delivered to the app. That was wrong. Delivery is wired end to end:
`cmd/dabberzd.providedBlocks` reads the config into `install.Provided`,
`install.Environment` turns it into `SMTP_URL` and `STORAGE_*` for an app that
declared them, `provision` seals those into the repo's vault, and
`workspace.workspaceEnvironment` reads the vault and lays the per-workspace
overrides over it. `install.Data.For` returning only `DATABASE_URL` is correct
and deliberate: the database is the one value that differs per workspace,
because a change gets its own copy.

What is actually missing is configuration, not code. `dbz-alpha.yaml` has
`mail_url: ""` and an empty storage block, so `Provided` is empty on that host
and Forms is refused at install with the missing names. That needs an SMTP
endpoint and an S3-compatible bucket, both of which are accounts and
credentials rather than work in this repository.

## What an events block is actually for

The real need is different and worth building separately: receiving events
from systems that are not a person with a browser. Stripe telling an app a
payment succeeded. GitHub telling it a branch moved. A provider telling it a
message bounced.

### The gap is in the access policy, not in the feature list

`domain.Access` has three modes and every one of them describes **people**:
`public` lets anyone in, `internal` requires a member, `hybrid` requires a
member except on listed paths. A webhook caller is a machine. It has no
session, will never sign in, and cannot be sent to a sign-in page.

Today the only way to receive one is a `hybrid` public path, which means an
endpoint with no authentication whatsoever — anybody who learns the URL can
post anything to it. That is not a webhook endpoint, it is an open door with
a webhook-shaped sign on it.

So what is missing is a fourth kind of access: **machine-callable,
authenticated by signature rather than by identity.**

### Shape

Consistent with the rule that apps never implement their own authentication,
the platform verifies and the app trusts what it is told:

- **A stable endpoint per installation**, `/hooks/{source}`, outside the
  sign-in rules and reachable only on that installation's hostname.
- **A shared secret per source**, held in the vault. Never an app setting:
  `config/settings.json` is written by the agent, and an agent that can edit
  the thing that authenticates a webhook can disable it.
- **Signature verification at the edge**, for the scheme the source uses —
  HMAC-SHA256 over the raw body is what Stripe, GitHub and Shopify all do,
  differing mainly in which header carries it.
- **An assertion to the app**, in the same shape as identity:
  `X-Dabberz-Hook: stripe`, stripped from anything inbound exactly as the
  identity headers are, so its presence means the platform put it there.

### The three things that get this wrong

**The raw body.** Signatures are computed over the exact bytes received. Any
middleware that parses JSON and re-serialises it before the check will fail
valid requests and, worse, may pass invalid ones if it normalises. The bytes
must reach the verifier untouched, which is a constraint on the proxy and not
a detail of the block.

**Replay.** A valid signed request stays valid forever unless something says
otherwise. Needs a timestamp window and a short-lived record of signatures
already seen. Both are cheap; neither is automatic.

**Delivery is at-least-once.** Sources retry, and a retry after a timeout can
arrive after the first attempt succeeded. Apps must be able to receive the
same event twice without doing the work twice. That is the app's job, but the
platform should say so loudly enough that nobody discovers it in production.

### What it is not

Not outbound. An app calling out to another service is a different problem,
and one the egress policy in `deploy/nftables/` deliberately narrows — worth
deciding on purpose rather than discovering when a rule refuses a connection.

Not a queue. Receiving, verifying and handing the event to the app
synchronously is enough for every case this platform has. A queue is what you
add when the app cannot keep up, and nothing here is near that.

## Order

1. Deliver mail and storage to apps. Unblocks four things.
2. Install Forms on dbz-alpha and point the marketing site's form at it. The
   first app, and the first dogfood.
3. The events block, when something actually needs to receive an event.

The third is the interesting one and the least urgent. Nothing today sends
dabberz a webhook.
