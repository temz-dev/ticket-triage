# Ticket Triage — demo video script

Target: ~2:30 (under 5:00, Codegeist hard limit). Voiceover only, no facecam.
Calm male voice "Measured Sundial" (avocado_v2:qvd_00325). Captions
FontSize 15, MarginV 12.

## Footage — honest note

Headless Chromium in this sandbox cannot reach the live Atlassian demo
site (ERR_TUNNEL_CONNECTION_FAILED, confirmed 2026-12-09), and it has no
Atlassian session, so a continuous live screen recording was not possible.
The visuals are REAL screenshots captured during the verified live triage
run on the demo site on 9 Dec 2026 (browser task 02afb633, v2.2.0):
F1 = the messy issue with the Ticket Triage panel and its "Triage this
issue" starter; F2 = the answer's top (priority, labels, assignee);
F3 = the answer's bottom (Expected Result, Steps to Reproduce); crop =
enlarged crop of the "Suggested Assignee: Mitch Davis" line from the same
run. Presented as stills with a slow zoom — NOT a continuous recording.
Nothing in them is staged or retyped: every word on screen is the agent's
real answer to PLAT-33510.

All numbers and quotes below are the verified live output for
PLAT-33510 ("Login page broken for some users", Bug, To Do, Unassigned),
checked 2026-12-09:
- Priority: Critical — "the issue impacts user access to the platform and
  is reported as urgent."
- Labels: login, authentication, regression.
- Assignee: Mitch Davis — "on the team, no open items, free to take this."
- Drafted description: Problem (intermittent login failures, possibly
  after a recent update, browsers unknown), Expected Result (log in
  consistently across all supported browsers), Steps to Reproduce
  (navigate, log in, observe intermittent failure).
- The agent only reads. After triage the issue was still To Do, Unassigned,
  no labels, original description unchanged.
- Honest limit, stated in the video: on this fresh demo site there were no
  similar past issues and no linked Confluence page, so the triage shows
  priority, labels, assignee and description — not a Confluence or
  precedent citation. The agent said so plainly when asked.

Speak calmly, a little slower than normal. Short sentences.

## Beat 1 — 0:00–0:25 — The problem

**On screen:** F1 — the messy issue on the left, Ticket Triage panel on
the right with "Triage this issue".

**Say:**

> "Every team has them. Issues that land in Jira half-written. No
> priority, no labels, no owner — just a sentence, and a plea to fix it
> fast. Triage eats the morning. This is Ticket Triage, a Rovo agent for
> Jira. You open the messy issue, ask it to triage, and it does the
> reading for you."

## Beat 2 — 0:25–0:55 — The ask, and the answer

**On screen:** F2 — the answer's top: Priority Critical, Labels,
Assignee Mitch Davis, Drafted Description heading.

**Say:**

> "Here's a real one. Login page broken for some users. The description
> is one rushed sentence. I ask Ticket Triage to triage it. It reads the
> issue, and answers with a priority, labels, and a person. Critical, it
> says — the issue blocks people logging in, and it's reported as urgent.
> Labels: login, authentication, regression."

## Beat 3 — 0:55–1:25 — The assignee

**On screen:** the enlarged crop — "Suggested Assignee: Mitch Davis — on
the team, no open items, free to take this."

**Say:**

> "The assignee is the part most tools guess at. Ticket Triage doesn't
> guess. It checks Teamwork Graph — who actually works on this project,
> and who has room. Mitch Davis. On the team, no open items, free to take
> this. On a fresh project with no history, it still names a real person —
> the lead or the reporter if the team is empty."

## Beat 4 — 1:25–2:00 — The drafted description

**On screen:** F3 — Expected Result and Steps to Reproduce in the
drafted description.

**Say:**

> "Then it rewrites the mess into something a developer can actually use.
> Problem, expected result, and steps to reproduce — all drawn from that
> one sentence. Nothing invented. And on a fresh site like this one, it
> says so plainly when there are no similar past issues and no linked
> pages to learn from."

## Beat 5 — 2:00–2:30 — Read-only, close

**On screen:** title card — "Ticket Triage — a Rovo agent for Jira ·
Codegeist 2026 · Apps for Software Teams".

**Say:**

> "And it never touches the issue. It only reads. The issue stays exactly
> as it was — still to do, still unassigned — until you apply the
> suggestions yourself. Ticket Triage. A Rovo agent for Jira, built for
> Codegeist 2026."

Stop recording.

## If something goes wrong mid-build

- If a frame is not legible at 1080p, re-crop from the original snapshot
  instead of upscaling a small crop — do not ship blurry text.
- If the voiceover for a beat runs longer than its target, lengthen that
  beat's still rather than speeding the voice up.
- The triage quotes must match the verified output above word for word.
  If any quote differs, stop and re-check the live answer before shipping.
