# Ticket Triage Agent — design

Codegeist 2026, Apps for Software Teams. Bonus tracks: Best Agents (rovo:agent) + Teamwork Graph.
Deadline Tue 22 Dec 2026 21:00 WAT. Winners ~15 Feb 2027.

## What it does

A Rovo agent you chat with in Jira. Open a messy new issue, open Rovo Chat, pick
Ticket Triage, and ask it to triage the issue (it reads the issue already open on
screen, or you give it a key like PROJ-123). It reads the issue and its linked
Confluence pages, then answers with:

- a suggested **priority**, with the reason, grounded in similar past issues;
- suggested **labels**, grounded in similar past issues and the linked pages;
- a suggested **assignee**, from Teamwork Graph — who actually works on this
  project, and who has capacity;
- a **clean drafted description** (problem / expected / steps), rewritten from the
  messy original.

It only reads. It never changes the issue. The user applies the suggestions.

## Actions (all GET, read-only — the verified small pattern)

| Action | What it reads | Source |
|---|---|---|
| `read-triage-context` | Issue fields (summary, description, status, priority, labels, assignee, reporter, components) + the body text of up to 3 linked Confluence pages (via the issue's remote links) | Jira REST + Confluence REST, as the user |
| `find-assignee-candidates` | The asker's teams, their members, and each member's open work in the same project; ranked by same-project work, then by fewest open items | Teamwork Graph curated queries, as the user |

**Assignee fallback (fixed 2026-12-09, v2.1.0):** the first version dropped
every team member with no open work, so on a fresh site it returned nobody
even though the team and its members were read fine. Now every member is a
candidate (no open items means free, not unqualified), each with a `reason`
the agent quotes. If the team path yields nothing at all, it falls back to
the project lead, then the reporter — so it always names a real person.
Ranking stays: same-project work first, then fewest open items.
| `find-similar-issues` | Up to 8 recent issues in the same project matching the summary's key words, with priority, labels, assignee and status | Jira JQL search, as the user |

Three actions, like the verified demo (234 lines JS, 81-line manifest, 11-line
prompt, 3 GET actions, 8 scopes). Responses are kept small (page text truncated,
lists capped) — well under Rovo's ~1 MB and ~20 s per-action limits.

## Scopes (8)

- `read:jira-user` — resolve a person by name (assignee lookup)
- `read:jira-work` — read the issue and run the JQL search
- `read:confluence-content.all` — read linked Confluence page bodies
- `read:page:confluence` — view Confluence pages
- `read:graph:issue:jira` — graph work items
- `read:graph:issue-status:jira` — graph work-item status
- `read:graph:user:atlassian` — graph users
- `read:graph:team:atlassian` — graph teams

## Teamwork Graph client (src/twg.js)

Reused from the verified Codegeist demo pattern (dev.to, Nov 2026), with the
operation prefix changed to `triage_`:

- Every operation is named `[company]_[operation]` (company >= 3 chars,
  operation >= 4 chars) or the API answers HTTP 200 with a DataFetchingException.
- Curated GraphQL queries only (raw Cypher is refused for apps). Pages of 25,
  `after` cursors. Up to 3 retries on transient errors with backoff.
- A query counts as good only when it has data and no errors — HTTP 200 alone
  does not prove success. A rate-limited call can come back with zero rows, so
  "empty plus errors" is reported as "could not read", never as "nothing there".
- `requestTeamworkGraph` exists on `asUser()` only, so every call runs as the
  person chatting and only returns what they can already see.

## Prompt (prompts/prompt.md)

Tells the agent which action answers which question, to answer in short plain
sentences, to name people and issue keys exactly as the actions return them, to
say a part may be incomplete when an action reports a source could not be read,
and never to invent people, issues or labels.

## Files

- `manifest.yml` — one `rovo:agent`, three `action` modules, three `function`
  modules, the `agent-prompt` resource, 8 scopes, runtime `nodejs24.x`.
- `package.json` — `@forge/api@8.4.0` (the version the graph demo verified).
- `prompts/prompt.md` — the agent prompt.
- `src/twg.js` — Teamwork Graph client (operations, paging, retries).
- `src/index.js` — the three action handlers.

## Setup (needs Temz — see the blocker note in the build report)

1. `forge login` — Temz signs in to Atlassian in the browser (or supplies an
   Atlassian API token as FORGE_EMAIL + FORGE_API_TOKEN).
2. `forge site provision` — Forge demo site (enterprise Jira/Confluence/JSM +
   Rovo, 90 days). Do NOT use the free Cloud Developer Bundle site: Rovo is
   not on it.
3. `forge create --template rovo-agent-rovo` registers the app and writes its
   id into manifest.yml. This project's manifest has a placeholder app id that
   must be replaced with the real one.
4. `npm install`, `forge deploy -e development`,
   `forge install -e development --site <demo-site> --product jira`
   (an org admin approves the graph scopes), then enable the agent in
   Chat > Browse Agents.
5. Verify in Rovo chat on a real issue: triage it and confirm priority,
   labels, assignee and the drafted description are all grounded in the
   action data.

## Demo video (under 5 min, later)

Open a messy issue in Jira, open Rovo Chat, pick Ticket Triage, ask it to triage.
Show the priority/labels/assignee/description answer, then point at the linked
Confluence page and the similar-issue precedent it used. Keep the working app
on screen in the first minute.

## What this is not

- It does not write to the issue (no CREATE/UPDATE actions). Rovo agents
  triggered by automation rules won't call write actions anyway, and a
  read-only agent is safer to demo and to install.
- It does not use `app.rovo` metadata in the manifest: Forge CLI 16 rejects it
  at lint/deploy.
- It does not call the graph as the app: `requestTeamworkGraph` is only on
  `asUser()` in @forge/api 8.4.0.
