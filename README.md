<div align="center">

🎫

# Jira

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=node.js&logoColor=white)
![npm](https://img.shields.io/npm/v/@kud/jira?style=flat-square&color=CB3837)
![MIT](https://img.shields.io/badge/licence-MIT-22C55E?style=flat-square)

**Headless Jira client — issues, comments, attachments, ADF conversion, agile boards and instance metadata, with no environment or process dependencies**

<a href="https://kud.io/projects/jira">Website</a> · <a href="https://kud.io/projects/jira/docs">Documentation</a>

</div>

## Features

- **Factory, not a class** — `createJiraClient(options)` returns a plain object of methods: no `new`, no inheritance, nothing to extend.
- **Nearly 60 methods, one client** — issues, comments, attachments, worklogs, watchers, links (including remote links), projects, boards, sprints, epics, backlog and ranking, people search and instance metadata all come off the same object.
- **No environment coupling in the client** — it never reads `process.env` or calls `process.exit`; every credential and setting arrives through the options object, so the same client behaves identically in a CLI, an MCP server, a TUI or a test. Config loading lives separately in `loadConfig`, for hosts that want the shared lookup.
- **Injectable `fetch`** — defaults to `globalThis.fetch`; pass a fake for tests or a wrapped one for logging and retries.
- **ADF and Markdown, both ways** — `adfToMarkdown` and `markdownToAdf` convert Jira's document format without ever emitting ANSI or HTML.
- **Attachments that know where they came from** — `locateAttachments` maps each one back to the body, description or comment that referenced it, and `uploadAttachment` / `downloadAttachment` handle the multipart and redirect quirks.
- **JQL helpers and typed errors** — `buildJql`, `searchJql` and friends compose and escape queries; `isJiraApiError` and `errorMessagesOf` give callers an error they can act on.
- **Zero runtime dependencies** — plain `fetch` and Node platform APIs only.

## Install

```sh
npm install @kud/jira
```

## Usage

```ts
import { createJiraClient, loadConfig } from "@kud/jira"

const jira = createJiraClient({
  baseUrl: "jira.example.com",
  email: "me@example.com",
  token: process.env["JIRA_TOKEN"]!,
})

const issue = await jira.getIssue("ACME-1234")
console.log(issue.fields.summary)

const results = await jira.searchIssues(
  "project = ACME AND status = 'In Progress'",
  { limit: 20 },
)

const transitions = await jira.getTransitions("ACME-1234")
await jira.transitionIssue("ACME-1234", transitions[0].id, {
  resolution: { name: "Done" },
})
```

`baseUrl` accepts a bare host as readily as a full URL. When you would rather not wire credentials by hand, `loadConfig()` resolves the instance URL, email and token from the environment and an optional config file, and returns `{ config }` ready for `createJiraClient`, or `{ missing }` naming every absent value.

| Area                | What you get                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------- |
| Issues              | get, create, update, delete, assign, transitions (with screen fields), changelog                                |
| Comments            | list, add, update, delete, with ADF bodies                                                                      |
| Attachments         | upload from a path or bytes, download, locate where each was used                                               |
| Worklogs and links  | worklogs (add, update, delete), watchers, issue links, remote links, `flattenIssueLinks`                        |
| Projects            | projects, versions, components, statuses per issue type                                                         |
| Agile               | boards, board configuration, sprints, epics, backlog, `moveIssuesToSprint`, `moveIssuesToBacklog`, `rankIssues` |
| People and metadata | user search, fields, issue types, priorities, resolutions, statuses, labels, filters, dashboards, permissions   |

### Mentions

`markdownToAdf` turns a mention written in brackets into a Jira `mention` node, which notifies the person:

- `@[5b10ac8d82e05b22cc7d4ef5]` or `@[557058:f58131cb-…]`: an account id, taken as is.
- `@[Ada Lovelace]`: a display name, resolved through the `mention` option.

Only the bracketed form counts. A bare `@word` stays text, so emails (`ada@acme.example`), scoped packages (`@kud/jira`) and handles never turn into mentions by accident, and a name with spaces needs no quoting. A mention inside a code span, a fence or a link label also stays text.

The converter is synchronous and makes no requests, so resolving names is the caller's job. `mentionNames` lists the display names a text mentions, parsed exactly as the converter parses them; look each one up, then convert:

```ts
import { markdownToAdf, mentionNames } from "@kud/jira"

const people = new Map()
for (const name of mentionNames(body)) {
  const [user] = await jira.searchUsers(name) // pick exactly one match yourself
  people.set(name, { id: user.accountId, text: `@${user.displayName}` })
}
const doc = markdownToAdf(body, { mention: (name) => people.get(name) })
```

A name the lookup does not return stays text. `adfToMarkdown` writes a mention back as `@[accountId]`, so a converted text reads back as the same person; pass `{ mentions: "text" }` as its third argument for output a person reads, which prints the `@Display Name` Jira stored instead.

### Threaded replies

`addComment(key, body, { parentId: 3117635 })` posts the comment as a reply to comment `3117635`. It still resolves with nothing, so a client typed against an older version stays compatible. `getComments` exposes a returned `parentId` on each comment.

> Atlassian does not document `parentId`: the Jira Cloud REST v3 `Comment` schema, used both for the add request and for the comments it returns, has no such field. Posting with it was checked against a live Jira Cloud site, where the comment nested under its parent. Treat it as observed behaviour, not a stable contract, and expect `parentId` to be missing from comments Jira returns.

## Development

```
src/
├── index.ts          # public API surface, re-exports everything below
├── client.ts         # createJiraClient factory and all client methods
├── config.ts         # loadConfig, readFileConfig, configPath
├── jql.ts            # JQL building, escaping and search-box helpers
├── types.ts          # Jira REST and Agile response shapes
├── adf.ts            # ADF and Markdown conversion
└── attachments.ts    # attachment origin tracking, sniffing, download
```

```sh
git clone https://github.com/kud/jira.git
cd jira
npm install
npm run build
npm test
```

Consumed by [`@kud/jira-cli`](https://github.com/kud/jira-cli), which extracted this package's logic from its own API layer so further surfaces, an MCP server or a TUI, could share one client.

📚 **Full documentation → [jira/docs](https://kud.io/projects/jira/docs)**

---

MIT © [kud](https://github.com/kud) — Made with ❤️
