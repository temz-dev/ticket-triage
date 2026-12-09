# Ticket Triage — a Rovo agent for Jira

Codegeist 2026 entry. Category: Apps for Software Teams. Bonus tracks: Best
Agents (rovo:agent) + Teamwork Graph.

Open a messy Jira issue, open Rovo Chat, pick Ticket Triage, and ask it to triage
the issue. It reads the issue and its linked Confluence pages, then answers with
a suggested priority (grounded in similar past issues), suggested labels, a
suggested assignee (from Teamwork Graph — who works on this project and has
capacity), and a clean drafted description. It only reads; it never changes the
issue.

## Files

- `manifest.yml` — one `rovo:agent`, three read-only `action` modules, 8 scopes.
- `prompts/prompt.md` — the agent prompt.
- `src/index.js` — the three action handlers.
- `src/twg.js` — Teamwork Graph client (curated queries, paging, retries).
- `DESIGN.md` — the full design note.

## Setup

1. `forge login` (Atlassian account, browser sign-in).
2. `forge site provision` — Forge demo site (enterprise Jira/Confluence/JSM +
   Rovo, 90 days). Do NOT use the free Cloud Developer Bundle site: Rovo is
   not on it.
3. `forge create --template rovo-agent-rovo` registers the app and writes its
   id into `manifest.yml`. Replace the `REPLACE-WITH-REAL-APP-ID` placeholder
   in this project's manifest with that id.
4. `npm install` then `forge deploy -e development`, then
   `forge install -e development --site <demo-site> --product jira`
   (an org admin approves the graph scopes). Enable the agent in
   Chat > Browse Agents.
5. Ask it to triage a real issue in Rovo chat and check `forge logs`.

## Test it

In Rovo chat on an open issue: "Triage this issue". Expect a priority with a
reason, labels, an assignee with a reason, and a drafted description — all
grounded in the action data, with a note if any source could not be read.
