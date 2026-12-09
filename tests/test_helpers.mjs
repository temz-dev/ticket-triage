// Unit tests for the Ticket Triage actions and pure helpers.
// Runs in plain Node (no Forge runtime) by importing the module — the module
// only defines functions at import time and makes no Forge calls.
import assert from "node:assert/strict";
import * as actions from "../src/index.js";

// --- The three action handlers exist ----------------------------------------
const names = ["readTriageContext", "findAssigneeCandidates", "findSimilarIssues"];
for (const n of names) {
  assert.equal(typeof actions[n], "function", `${n} should be an exported function`);
}
console.log("exports: 3 action handlers OK");

// --- Actions with no issue key ask for one (no throw, no Forge call) --------
for (const n of names) {
  const r = await actions[n]({});
  assert.ok(r && typeof r.error === "string" && /key such as/i.test(r.error), `${n} should ask for a key`);
}
console.log("no-key behaviour: all 3 actions ask for a key OK");

// --- Actions with a key but no Forge runtime fail gracefully -----------------
for (const n of names) {
  const r = await actions[n]({ issueKey: "PROJ-123" });
  assert.ok(r && typeof r === "object", `${n} should return an object`);
  assert.ok(typeof r.error === "string", `${n} should return an { error } outside Forge, got: ${JSON.stringify(r).slice(0, 120)}`);
}
console.log("outside-Forge behaviour: all 3 actions return { error } gracefully OK");

// --- Pure helpers ------------------------------------------------------------
assert.equal(actions.projectKeyOf("PROJ-123"), "PROJ");
assert.equal(actions.projectKeyOf("ABC-9"), "ABC");
console.log("projectKeyOf: OK");

assert.equal(actions.issueKeyOf({ issueKey: "proj-7" }), "PROJ-7");
assert.equal(actions.issueKeyOf({ context: { jira: { issueKey: "x-1" } } }), "X-1");
assert.equal(actions.issueKeyOf({}), "");
console.log("issueKeyOf: OK");

// ADF (Jira description) to plain text.
const adf = {
  type: "doc",
  version: 1,
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Login broken" }] },
    { type: "paragraph", content: [{ type: "text", text: "Users cannot log in after the update." }] },
    { type: "bulletList", content: [
      { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Step one" }] }] },
      { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Step two" }] }] },
    ]},
  ],
};
const adfOut = actions.adfText(adf);
assert.ok(adfOut.includes("Login broken"), "ADF heading kept");
assert.ok(adfOut.includes("Users cannot log in"), "ADF paragraph kept");
assert.ok(adfOut.includes("Step one") && adfOut.includes("Step two"), "ADF list kept");
assert.equal(actions.adfText(null), "");
assert.equal(actions.adfText("plain string"), "plain string");
console.log("adfText: OK");

// Confluence storage XHTML to plain text.
const html = "<h1>Runbook</h1><p>Restart the <strong>service</strong> &amp; check &lt;logs&gt;.</p>";
const text = actions.htmlToText(html);
assert.equal(text, "Runbook Restart the service & check <logs>.");
console.log("htmlToText: OK");

// Confluence page id extraction.
assert.equal(actions.confluencePageId("https://x.atlassian.net/wiki/spaces/ENG/pages/123456/Title"), "123456");
assert.equal(actions.confluencePageId("https://x.atlassian.net/wiki/pages/viewpage.action?pageId=789"), "789");
assert.equal(actions.confluencePageId("https://x.atlassian.net/wiki/display/ENG/Title"), null);
assert.equal(actions.confluencePageId("https://example.com/other"), null);
console.log("confluencePageId: OK");

assert.equal(actions.isConfluenceUrl("https://x.atlassian.net/wiki/spaces/ENG/pages/1/T"), true);
assert.equal(actions.isConfluenceUrl("https://github.com/foo"), false);
console.log("isConfluenceUrl: OK");

// Key words for the JQL search: drops stopwords and short words, keeps order.
assert.deepEqual(actions.keywordsOf("Login fails after password reset on mobile"), ["login", "fails", "password"]);
assert.deepEqual(actions.keywordsOf("The user cannot log in"), ["cannot"]);
assert.deepEqual(actions.keywordsOf("Bug in the app"), []);
console.log("keywordsOf: OK");

assert.equal(actions.truncate("abcdef", 4), "abcd…");
assert.equal(actions.truncate("abc", 4), "abc");
console.log("truncate: OK");

// --- Assignee ranking and fallback (the fresh-site fix) --------------------

// candidateReason: one line Rovo can use as the "why".
assert.ok(actions.candidateReason({ sameProjectOpen: 2, openCount: 3 }, "PLAT").includes("PLAT"), "reason names the project");
assert.ok(actions.candidateReason({ sameProjectOpen: 2, openCount: 3 }, "PLAT").includes("2 open"), "reason gives the same-project count");
assert.ok(actions.candidateReason({ sameProjectOpen: 0, openCount: 3 }, "PLAT").includes("none in PLAT"), "reason says no same-project work");
assert.ok(actions.candidateReason({ sameProjectOpen: 0, openCount: 0 }, "PLAT").includes("no open items"), "reason says free when nothing is open");
console.log("candidateReason: OK");

// Fresh-site shape (the demo-site bug): every team member has zero open work.
// The old filter dropped them all and the agent said "no candidates".
const freshRows = [
  { name: "Mitch Davis", accountId: "aaa", sameProjectOpen: 0, openCount: 0, sameProjectWork: [] },
  { name: "Temitope Ojo", accountId: "bbb", sameProjectOpen: 0, openCount: 0, sameProjectWork: [] },
];
const fresh = actions.rankCandidates(freshRows, "PLAT");
assert.equal(fresh.length, 2, "fresh site: every member is still a candidate");
assert.ok(fresh.every((c) => typeof c.reason === "string" && c.reason.length > 0), "fresh site: every candidate has a reason");
assert.deepEqual(fresh.map((c) => c.name), ["Mitch Davis", "Temitope Ojo"], "fresh site: order is stable when all are equal");
// Plain-text name fix: candidates carry only the display name, never an
// accountId — an accountId lets Rovo emit a mention chip that renders blank.
assert.ok(fresh.every((c) => typeof c.name === "string" && c.name.length > 0), "fresh site: every candidate has a plain display name");
assert.ok(fresh.every((c) => !("accountId" in c)), "fresh site: candidates carry no accountId");
console.log("rankCandidates fresh site: OK");

// Mixed work: same-project work first, then fewest open items.
const mixedRows = [
  { name: "Busy", accountId: "1", sameProjectOpen: 0, openCount: 5, sameProjectWork: [] },
  { name: "Expert", accountId: "2", sameProjectOpen: 2, openCount: 4, sameProjectWork: [{ key: "PLAT-1", summary: "x", status: "In Progress" }] },
  { name: "Free", accountId: "3", sameProjectOpen: 0, openCount: 0, sameProjectWork: [] },
  { name: "Dabbler", accountId: "4", sameProjectOpen: 1, openCount: 1, sameProjectWork: [{ key: "PLAT-2", summary: "y", status: "To Do" }] },
];
const mixed = actions.rankCandidates(mixedRows, "PLAT");
assert.deepEqual(mixed.map((c) => c.name), ["Expert", "Dabbler", "Free", "Busy"], "ranking: same-project first, then fewest open");
assert.equal(mixed[0].reason.includes("PLAT"), true, "top candidate reason names the project");
assert.ok(mixed.every((c) => !("accountId" in c)), "ranking: candidates carry no accountId");
console.log("rankCandidates mixed: OK");

// Caps at 5.
const many = Array.from({ length: 8 }, (_, i) => ({ name: `M${i}`, accountId: `${i}`, sameProjectOpen: 0, openCount: 0, sameProjectWork: [] }));
assert.equal(actions.rankCandidates(many, "PLAT").length, 5, "ranking caps at 5");
console.log("rankCandidates cap: OK");

// fallbackCandidates: lead first, then reporter; same person deduped.
const fb = actions.fallbackCandidates(
  { name: "Mitch Davis", accountId: "aaa" },
  { name: "Temitope Ojo", accountId: "bbb" }
);
assert.deepEqual(fb.map((c) => c.name), ["Mitch Davis", "Temitope Ojo"], "fallback: lead then reporter");
assert.equal(fb[0].reason, "project lead", "fallback: lead reason");
assert.ok(fb[1].reason.includes("reported"), "fallback: reporter reason");
assert.ok(fb.every((c) => typeof c.name === "string" && c.name.length > 0), "fallback: every candidate has a plain display name");
assert.ok(fb.every((c) => !("accountId" in c)), "fallback: candidates carry no accountId");
const fbDup = actions.fallbackCandidates(
  { name: "Mitch Davis", accountId: "aaa" },
  { name: "Mitch Davis", accountId: "aaa" }
);
assert.equal(fbDup.length, 1, "fallback: same person as lead and reporter is listed once");
assert.deepEqual(actions.fallbackCandidates(null, null), [], "fallback: nothing in, nothing out");
console.log("fallbackCandidates: OK");

console.log("ALL UNIT TESTS PASSED");
