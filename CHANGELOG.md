# Changelog

All notable changes to this project are documented here.

---

## 0.8.1 — 2026-12-09

### Fixes

- `addComment` resolves with `void` again, as before 0.8.0. Returning the created comment had broken type compatibility, so a newer client could not be passed where an older one was expected; the `parentId` option is unchanged. ([e2ca493](https://github.com/kud/jira/commit/e2ca4936c62feb4328df9676a870bc9fa6ab5b53))

---

## 0.8.0 — 2026-12-09

### Highlights

- `addComment(key, body, { parentId })` posts a threaded reply and now resolves to the created comment. `parentId` is undocumented by Atlassian and only observed working on a live site, so don't treat it as a stable contract. ([119a264](https://github.com/kud/jira/commit/119a26487d46a7495d45ac4ea6ec8b5bf594cf83))
- `JiraComment` gains an optional `parentId`, present only if Jira returns it (unverified). ([119a264](https://github.com/kud/jira/commit/119a26487d46a7495d45ac4ea6ec8b5bf594cf83))
- `adfToMarkdown(doc, media, { mentions: "text" })` prints the stored `@Display Name` for human-readable output; the default stays `@[accountId]` so round trips still work. ([119a264](https://github.com/kud/jira/commit/119a26487d46a7495d45ac4ea6ec8b5bf594cf83))

---

## 0.7.3 — 2026-12-09

### Highlights

- `markdownToAdf` turns `@[accountId]` and `@[Ada Lovelace]` into Jira mentions that notify; display names resolve through the new `mention` option, and only the bracketed form counts. ([45bbd44](https://github.com/kud/jira/commit/45bbd44854ee404772b5ae8801d9ffce5f21bb17))
- New `mentionNames(text)` lists the display names to resolve, and `isAccountId` tells an id from a name. ([45bbd44](https://github.com/kud/jira/commit/45bbd44854ee404772b5ae8801d9ffce5f21bb17))
- `adfToMarkdown` now writes mentions as `@[accountId]`, so they round-trip; readers see the id rather than the display name. ([45bbd44](https://github.com/kud/jira/commit/45bbd44854ee404772b5ae8801d9ffce5f21bb17))

### Fixes

- Emails, `@scope/package` names, bare `@word` and mentions inside code spans, fences or link labels stay plain text. ([45bbd44](https://github.com/kud/jira/commit/45bbd44854ee404772b5ae8801d9ffce5f21bb17))
- Link labels may now contain one level of brackets. ([45bbd44](https://github.com/kud/jira/commit/45bbd44854ee404772b5ae8801d9ffce5f21bb17))

---

## 0.7.2 — 2026-12-09

### Highlights

- `markdownToAdf` turns GFM tables into real Jira tables, with the first row as the header and bold, code, links and issue keys such as `ACME-123` kept inside cells. `adfToMarkdown` escapes literal pipes so tables round-trip. ([a33de9f](https://github.com/kud/jira/commit/a33de9fc9d754e8fee9dba4331069cc70e0304cb))

### Fixes

- Pipes inside code spans, or escaped as `\|`, stay literal in cells; ragged rows are padded or cut, and a pipe-laden line with no delimiter row stays a paragraph. ([a33de9f](https://github.com/kud/jira/commit/a33de9fc9d754e8fee9dba4331069cc70e0304cb))

---

## 0.7.1 — 2026-11-30

### Highlights

- `markdownToAdf` keeps line structure: a single newline inside a paragraph becomes a hard break, bold spanning a line still closes, and a heading followed by text becomes a heading plus a paragraph. ([b8fb233](https://github.com/kud/jira/commit/b8fb233cc9db73067ca77412465c6255f6a59bff))

<details>
<summary>Internal (2 commits)</summary>

- Weekly grouped Dependabot updates with auto-merge for green minor and patch bumps, and a `@types/node` dev-dependency bump. ([3be90db](https://github.com/kud/jira/commit/3be90db6319beeafd610ffc8f11a6a02edb26abd), [dfaf928](https://github.com/kud/jira/commit/dfaf928586a7b8269b5d17e1747a0f436621548c))

</details>

---

## 0.7.0 — 2026-11-23

### Highlights

- `markdownToAdf` turns `- [ ]` and `- [x]` items into real Jira checkboxes: each run becomes a `taskList` of `taskItem`s, and plain bullets in the same list stay a bullet list. `adfToMarkdown` renders them back as `- [ ]` / `- [x]`, nested lists indented. ([a66a2ae](https://github.com/kud/jira/commit/a66a2ae2add27a2bfe75e556c2fb22cf0f79134a))
- `**bold**` now becomes the `strong` mark, and bare `https://` URLs and `owner/repo#N` references become links, the latter to the GitHub issue or pull request. ([4466d3d](https://github.com/kud/jira/commit/4466d3d9b5ef400603ba5d75e44a4e69bdf59c02))
- A new `baseUrl` option, `markdownToAdf(text, { baseUrl })`, links bare issue keys such as `SHOP-123` to `<baseUrl>/browse/SHOP-123`. Standards that look like keys (`UTF-8`, `SHA-256`, `RFC-9110` and the like) stay text, and without the option every key does. ([4466d3d](https://github.com/kud/jira/commit/4466d3d9b5ef400603ba5d75e44a4e69bdf59c02))

### Fixes

- A fenced code block with a blank line inside is no longer torn into separate blocks, and nothing inside a fence or a code span is read as a list, a mark or a link. ([4466d3d](https://github.com/kud/jira/commit/4466d3d9b5ef400603ba5d75e44a4e69bdf59c02))

---

## 0.6.0 — 2026-10-30

### Highlights

- `getIssue` now returns an issue's `issuelinks` and `subtasks`, typed with the new `JiraIssueLink`, `JiraLinkedIssue` and `JiraSubtask`. Search results are unchanged. ([b1c30e4](https://github.com/kud/jira/commit/b1c30e4e37cc761cba3e7ef193f96e3df90cad3e))
- `flattenIssueLinks(issue)` turns those links into plain `{ direction, type, key, summary, status }` entries, so consumers stop unpicking inward and outward sides themselves. ([b1c30e4](https://github.com/kud/jira/commit/b1c30e4e37cc761cba3e7ef193f96e3df90cad3e))

### Fixes

- Any successful response with an empty body now resolves instead of throwing "Unexpected end of JSON input"; `linkIssues` was reporting failure on a successful 201. ([b1c30e4](https://github.com/kud/jira/commit/b1c30e4e37cc761cba3e7ef193f96e3df90cad3e))

---

## 0.5.0 — 2026-10-27

### Highlights

- The client can now edit and remove what it previously could only create: `updateComment`, `updateWorklog` and `deleteWorklog`. ([d1b0923](https://github.com/kud/jira/commit/d1b0923c90d18242f64db0e2601188bbeb2e1cfe))
- `uploadAttachment` attaches files to an issue, and `getRemoteLinks`, `createRemoteLink` and `deleteRemoteLink` manage its remote links, typed with the new `JiraRemoteLink`. ([d1b0923](https://github.com/kud/jira/commit/d1b0923c90d18242f64db0e2601188bbeb2e1cfe))
- Sprint planning is covered: `moveIssuesToSprint`, `moveIssuesToBacklog` and `rankIssues`. `rankIssues` throws naming each issue Jira refused when it answers 207 with partial failures. ([d1b0923](https://github.com/kud/jira/commit/d1b0923c90d18242f64db0e2601188bbeb2e1cfe))

---

## 0.4.0 — 2026-09-14

### Highlights

- `getBoardConfiguration(id)` returns a board's columns alongside the status ids each one claims, so a consumer can render a board without hand-mapping statuses to columns itself. ([62bda08](https://github.com/kud/jira/commit/62bda08e59d25e18bd70c67f89d83ad6d7f12052))
- `JiraIssueType` gains a `hierarchyLevel` and now types `issuetype` everywhere it appears — worth knowing if you build `issuetype` objects by hand, since the type is `JiraIssueType` (`id` + `name` + optional fields) rather than the old `{ name }`. `isContainerType(type)` is the one way to ask whether a type heads children (Epic, Initiative, and the like), instead of every consumer inventing its own check against `hierarchyLevel`.
- `errorMessagesOf(e)` pulls the actionable text straight out of Jira's own error shape — `errorMessages[]` or `errors{}` — so callers don't have to parse the API's inconsistent error responses by hand.
- The JQL helpers move down from `jira-cli` into the shared library: `jqlEscape`, `buildJql`, `looksLikeJql`, `textClause` and `searchJql` are now available to any consumer, not just the CLI.
- File configuration gains a `tabs` field, for defining custom board tabs.

---

## 0.3.0 — 2026-09-11

### Highlights

- Credential resolution moved down into the core, so any host built on `@kud/jira` — a TUI, a cockpit extension — can resolve an instance's URL, email and token the same way `@kud/jira-cli` does, and hand the result straight to `createJiraClient` instead of re-implementing the lookup. The new `loadConfig`, `readFileConfig` and `configPath` exports (with the `Config`, `FileConfig` and `CustomFieldRef` types) resolve `ATLASSIAN_BASE_URL` and `ATLASSIAN_USER_EMAIL` from the environment or `$XDG_CONFIG_HOME/jira/config.json`, while `ATLASSIAN_API_TOKEN` stays environment-only — a token found in the config file is treated as an error. A failed lookup returns every missing variable at once rather than stopping at the first. ([1289668](https://github.com/kud/jira/commit/128966868d839b88dc4ed546941f1ba657f0fbb3))

---
