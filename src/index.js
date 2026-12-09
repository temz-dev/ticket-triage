// Ticket Triage: three read-only Rovo actions.
// - readTriageContext: the issue + the body text of its linked Confluence pages.
// - findAssigneeCandidates: who should take it, from Teamwork Graph.
// - findSimilarIssues: recent issues in the same project, as precedent for priority/labels.
// Every action returns JSON (or { error }) and never throws. Anything that could
// only be read partly goes into `notes`, so the agent can say the answer may be
// incomplete instead of saying there is nothing.

import api, { route } from "@forge/api";
import { twgAll, Q, userAri } from "./twg.js";

const log = (event, data) => console.log(JSON.stringify({ triage: event, ...data }));

// Rovo puts the person chatting in payload.context.accountId.
const askerOf = (payload) => payload?.context?.accountId || null;

// The work item key from the action input, or the one open on screen.
export const issueKeyOf = (payload) =>
  String(payload?.issueKey || payload?.context?.jira?.issueKey || "").trim().toUpperCase();

// The project key is the part before the dash in PROJ-123.
export const projectKeyOf = (key) => key.split("-")[0];

// --- Small text helpers -----------------------------------------------------

// Atlassian Document Format (the Jira description) to plain text.
function adfToText(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (node.type === "text" && typeof node.text === "string") out.push(node.text);
  if (node.type === "mention" && node.attrs?.text) out.push(node.attrs.text);
  if (node.type === "hardBreak") out.push("\n");
  if (Array.isArray(node.content)) for (const child of node.content) adfToText(child, out);
  // Block nodes get a line break after them so paragraphs do not run together.
  if (["paragraph", "heading", "listItem", "codeBlock", "tableRow", "blockquote"].includes(node.type)) out.push("\n");
  return out;
}

export const adfText = (adf) => {
  if (!adf) return "";
  if (typeof adf === "string") return adf;
  return adfToText(adf).join("").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
};

// Confluence storage XHTML to plain text.
export const htmlToText = (html) => {
  if (!html) return "";
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
};

export const truncate = (text, max) => (text.length > max ? `${text.slice(0, max)}…` : text);

// Pull a numeric Confluence page id out of a remote-link URL.
// Handles /pages/viewpage.action?pageId=123 and /wiki/spaces/X/pages/123/Title.
export const confluencePageId = (url) => {
  if (!url) return null;
  const byParam = url.match(/[?&]pageId=(\d+)/);
  if (byParam) return byParam[1];
  const byPath = url.match(/\/pages\/(\d+)(?:\/|$)/);
  if (byPath) return byPath[1];
  return null;
};

export const isConfluenceUrl = (url) => /\/wiki\/|\/pages\/|\/display\//i.test(url || "");

// --- Shared readers ---------------------------------------------------------

async function readIssue(key) {
  let res;
  try {
    res = await api
      .asUser()
      .requestJira(
        route`/rest/api/3/issue/${key}?fields=summary,description,status,priority,labels,assignee,reporter,components,issuetype,created,project`
      );
  } catch (e) {
    return { error: `Could not read ${key}: ${String(e?.message || e).slice(0, 120)}` };
  }
  if (res.status === 404) return { error: `${key} does not exist or you cannot see it.` };
  if (!res.ok) return { error: `Could not read ${key} (${res.status}).` };
  return { issue: await res.json() };
}

const issueRow = (issue) => ({
  key: issue.key,
  summary: issue.fields?.summary || null,
  status: issue.fields?.status?.name || null,
  priority: issue.fields?.priority?.name || null,
  labels: issue.fields?.labels || [],
  assignee: issue.fields?.assignee?.displayName || null,
  reporter: issue.fields?.reporter?.displayName || null,
  type: issue.fields?.issuetype?.name || null,
  components: (issue.fields?.components || []).map((c) => c.name),
  created: issue.fields?.created || null,
});

async function teamsOf(accountId, notes) {
  const r = await twgAll("userTeams", Q.userTeams, { userId: userAri(accountId) }, "atlassianUserInTeams");
  if (!r.ok) notes.push(`teams could not be read: ${r.error}`);
  else if (!r.complete) notes.push("team list may be incomplete");
  return r.nodes.map((t) => ({ id: t.id, name: t.displayName }));
}

async function assignedTo(accountId, notes, maxPages = 1) {
  const r = await twgAll(
    "assignedWork",
    Q.assignedWork,
    { userId: userAri(accountId) },
    "atlassianUserAssignedJiraWorkItems",
    maxPages
  );
  if (!r.ok) notes.push(`assigned work could not be read: ${r.error}`);
  else if (!r.complete) notes.push(`showing the first ${r.nodes.length} assigned work items; there are more`);
  return r.nodes.map((n) => ({ key: n.key, summary: n.summary, status: n.status?.name || null, webUrl: n.webUrl }));
}

const isOpen = (status) => status && !/^(done|closed|resolved)$/i.test(status);

// --- Action 1: read the issue and its linked Confluence pages ---------------

export async function readTriageContext(payload) {
  const t0 = Date.now();
  const notes = [];
  const key = issueKeyOf(payload);
  if (!key) return { error: "Which work item? Give me a key such as PROJ-123." };

  const { issue, error } = await readIssue(key);
  if (error) return { error };

  // Linked Confluence pages, via the issue's remote links.
  const linkedPages = [];
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/${key}/remotelink`);
    if (res.ok) {
      const links = await res.json();
      const pageLinks = links
        .map((l) => l?.object?.url)
        .filter((u) => isConfluenceUrl(u))
        .map((u) => ({ url: u, pageId: confluencePageId(u) }))
        .filter((l) => l.pageId)
        .slice(0, 3);
      for (const link of pageLinks) {
        try {
          const pageRes = await api
            .asUser()
            .requestConfluence(route`/wiki/rest/api/content/${link.pageId}?expand=body.storage`);
          if (!pageRes.ok) {
            notes.push(`linked page ${link.pageId} could not be read (${pageRes.status})`);
            continue;
          }
          const page = await pageRes.json();
          linkedPages.push({
            title: page.title,
            url: link.url,
            text: truncate(htmlToText(page.body?.storage?.value || ""), 3000),
          });
        } catch (e) {
          notes.push(`linked page ${link.pageId} could not be read: ${String(e?.message || e).slice(0, 80)}`);
        }
      }
    } else {
      notes.push(`remote links could not be read (${res.status})`);
    }
  } catch (e) {
    notes.push(`remote links could not be read: ${String(e?.message || e).slice(0, 80)}`);
  }

  log("read-triage-context", { ms: Date.now() - t0, key, pages: linkedPages.length, notes: notes.length });
  return {
    workItem: { ...issueRow(issue), description: truncate(adfText(issue.fields?.description), 4000) },
    linkedPages,
    notes,
  };
}

// --- Action 2: who should take it, from Teamwork Graph ----------------------

// A one-line reason for a team-member candidate, so Rovo can say why this person.
export const candidateReason = (row, projectKey) => {
  if (row.sameProjectOpen > 0)
    return `works on ${projectKey} — ${row.sameProjectOpen} open item${row.sameProjectOpen === 1 ? "" : "s"} in this project`;
  if (row.openCount > 0)
    return `on the team — ${row.openCount} open item${row.openCount === 1 ? "" : "s"}, none in ${projectKey}`;
  return `on the team — no open items, free to take this`;
};

// Rank team members as assignee candidates. Everyone is a candidate, even
// with no open work — on a fresh site that is the normal case, and "no open
// items" means free, not unqualified. Prefer same-project work, then fewest
// open items (most capacity).
// The candidates returned to the agent carry ONLY the plain display name —
// no accountId. An accountId lets Rovo render the person as an ADF mention
// (a user chip) instead of plain text, and in an agent reply that chip does
// not resolve to a display name, so the name renders as a blank dot.
export const rankCandidates = (rows, projectKey, limit = 5) => {
  const withReason = rows.map((r) => ({
    name: r.name,
    sameProjectOpen: r.sameProjectOpen,
    openCount: r.openCount,
    sameProjectWork: r.sameProjectWork || [],
    reason: candidateReason(r, projectKey),
  }));
  return withReason
    .sort((a, b) => b.sameProjectOpen - a.sameProjectOpen || a.openCount - b.openCount)
    .slice(0, limit);
};

// Lead / reporter fallback candidates. Dedupe by accountId (then name) so the
// same person is not listed twice when they are both lead and reporter.
// The dedupe key is internal only — the returned candidates carry the plain
// display name and no accountId, for the same no-mention reason as above.
export const fallbackCandidates = (lead, reporter) => {
  const out = [];
  const seen = new Set();
  const add = (person, reason) => {
    if (!person) return;
    const key = person.accountId || person.name;
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push({ name: person.name, sameProjectOpen: 0, openCount: 0, sameProjectWork: [], reason });
  };
  add(lead, "project lead");
  add(reporter, "reported this issue — knows it best");
  return out;
};

async function readProjectLead(projectKey, notes) {
  let res;
  try {
    res = await api.asUser().requestJira(route`/rest/api/3/project/${projectKey}`);
  } catch (e) {
    notes.push(`project lead could not be read: ${String(e?.message || e).slice(0, 80)}`);
    return null;
  }
  if (!res.ok) {
    notes.push(`project lead could not be read (${res.status})`);
    return null;
  }
  const project = await res.json();
  const lead = project?.lead;
  if (!lead?.displayName) return null;
  return { name: lead.displayName, accountId: lead.accountId || null };
}

export async function findAssigneeCandidates(payload) {
  const t0 = Date.now();
  const notes = [];
  const key = issueKeyOf(payload);
  if (!key) return { error: "Which work item? Give me a key such as PROJ-123." };
  const projectKey = projectKeyOf(key);

  const asker = askerOf(payload);
  if (!asker) return { error: "I could not tell who is asking." };

  const myTeams = await teamsOf(asker, notes);
  const wanted = String(payload?.team || "").trim().toLowerCase();
  const team = wanted ? myTeams.find((t) => t.name.toLowerCase().includes(wanted)) : myTeams[0];
  if (!team && wanted) {
    return { error: `You are not in a team called "${payload.team}". Your teams: ${myTeams.map((t) => t.name).join(", ") || "none"}.` };
  }

  // Team path: every member is a candidate, even with no open work.
  if (team) {
    const members = await twgAll("teamMembers", Q.teamMembers, { teamAri: team.id }, "atlassianTeamMembers");
    if (!members.ok) {
      notes.push(`Members of ${team.name} could not be read: ${members.error}`);
    } else if (members.nodes.length === 0) {
      notes.push(`${team.name} has no members listed`);
    } else {
      // One page of assigned work per member, in parallel; cap at 10 members so
      // the action stays well inside Rovo's ~20 s per-action wait.
      const examined = members.nodes.slice(0, 10);
      const rows = await Promise.all(
        examined.map(async (m) => {
          const work = await assignedTo(m.accountId, notes, 1);
          const open = work.filter((w) => isOpen(w.status));
          const sameProject = open.filter((w) => w.key.startsWith(`${projectKey}-`));
          return {
            name: m.name,
            accountId: m.accountId || null,
            sameProjectOpen: sameProject.length,
            openCount: open.length,
            sameProjectWork: sameProject.slice(0, 3).map((w) => ({ key: w.key, summary: w.summary, status: w.status })),
          };
        })
      );
      const candidates = rankCandidates(rows, projectKey);
      if (members.nodes.length > 10) notes.push(`showing 10 of ${members.nodes.length} members`);
      if (candidates.length > 0) {
        log("find-assignee-candidates", { ms: Date.now() - t0, key, team: team.name, candidates: candidates.length, source: "team" });
        return { workItem: key, project: projectKey, team: team.name, candidates, notes: [...new Set(notes)] };
      }
      notes.push(`${team.name} has no members with any work listed`);
    }
  } else {
    notes.push("You are not in any Atlassian team yet");
  }

  // Fallback: project lead, then the reporter. Always name someone rather
  // than returning no one on a small or fresh site.
  const { issue, error: issueError } = await readIssue(key);
  if (issueError) notes.push(`issue could not be read for the fallback: ${issueError}`);
  const reporter = issue?.fields?.reporter
    ? { name: issue.fields.reporter.displayName, accountId: issue.fields.reporter.accountId || null }
    : null;
  const lead = await readProjectLead(projectKey, notes);
  const candidates = fallbackCandidates(lead, reporter);
  if (candidates.length === 0) {
    return { error: "No assignee could be found: no team members, no project lead and no reporter could be read.", notes: [...new Set(notes)] };
  }
  log("find-assignee-candidates", { ms: Date.now() - t0, key, team: team?.name || null, candidates: candidates.length, source: "fallback" });
  return { workItem: key, project: projectKey, team: team?.name || null, candidates, notes: [...new Set(notes)] };
}

// --- Action 3: similar past issues, as precedent -----------------------------

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "for", "to", "of", "in", "on", "with", "is", "are", "when", "after",
  "before", "not", "no", "it", "this", "that", "user", "users", "issue", "issues", "error", "bug",
  "problem", "fix", "please", "should", "would", "could", "from", "into", "does", "doing", "have",
  "has", "been", "also", "than", "then", "them", "they", "their", "there", "here", "what", "which",
]);

export const keywordsOf = (summary) => {
  const words = String(summary || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/);
  const seen = new Set();
  const out = [];
  for (const w of words) {
    if (w.length >= 4 && !STOPWORDS.has(w) && !seen.has(w)) {
      seen.add(w);
      out.push(w);
      if (out.length >= 3) break;
    }
  }
  return out;
};

export async function findSimilarIssues(payload) {
  const t0 = Date.now();
  const notes = [];
  const key = issueKeyOf(payload);
  if (!key) return { error: "Which work item? Give me a key such as PROJ-123." };
  const projectKey = projectKeyOf(key);

  const { issue, error } = await readIssue(key);
  if (error) return { error };

  const keywords = keywordsOf(issue.fields?.summary);
  if (keywords.length === 0) {
    return { workItem: key, keywords: [], similar: [], notes: ["the summary had no usable key words to search on"] };
  }

  // Search with the first two key words; fall back to one word if that finds nothing.
  let similar = [];
  for (const terms of [keywords.slice(0, 2), keywords.slice(0, 1)]) {
    const jql = `project = ${projectKey} AND text ~ "${terms.join(" ")}" ORDER BY created DESC`;
    let res;
    try {
      res = await api
        .asUser()
        .requestJira(
          route`/rest/api/3/search/jql?jql=${jql}&fields=summary,status,priority,labels,assignee,created&maxResults=10`
        );
    } catch (e) {
      return { error: `Similar-issue search failed: ${String(e?.message || e).slice(0, 120)}`, notes };
    }
    if (!res.ok) return { error: `Similar-issue search failed (${res.status}).`, notes };
    const found = (await res.json()).issues || [];
    similar = found.filter((i) => i.key !== key).slice(0, 8);
    if (similar.length > 0) break;
  }

  log("find-similar-issues", { ms: Date.now() - t0, key, keywords, found: similar.length });
  return {
    workItem: key,
    keywords,
    similar: similar.map((i) => issueRow(i)),
    notes,
  };
}
