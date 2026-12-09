import { describe, expect, it } from "vitest"
import {
  adfToMarkdown,
  isAccountId,
  markdownToAdf,
  mentionNames,
  type MentionTarget,
} from "./adf.js"

const mentionDoc = (attrs: Record<string, unknown>) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "mention", attrs }] }],
})

describe("adfToMarkdown mentions", () => {
  it("renders a mention as @[accountId], the form markdownToAdf reads back", () => {
    expect(
      adfToMarkdown(
        mentionDoc({ id: "5b10ac8d82e05b22cc7d4ef5", text: "@Ada" }),
      ),
    ).toBe("@[5b10ac8d82e05b22cc7d4ef5]")
  })

  it("renders the stored @Display Name in text mode, for people to read", () => {
    const doc = mentionDoc({
      id: "5b10ac8d82e05b22cc7d4ef5",
      text: "@Ada Lovelace",
    })

    expect(adfToMarkdown(doc, undefined, { mentions: "text" })).toBe(
      "@Ada Lovelace",
    )
    expect(adfToMarkdown(doc, undefined, { mentions: "id" })).toBe(
      "@[5b10ac8d82e05b22cc7d4ef5]",
    )
  })

  it("keeps @[accountId] in text mode when Jira stored no text", () => {
    expect(
      adfToMarkdown(mentionDoc({ id: "5b10ac8d82e05b22cc7d4ef5" }), undefined, {
        mentions: "text",
      }),
    ).toBe("@[5b10ac8d82e05b22cc7d4ef5]")
  })

  it("does not leak text mode into the next call", () => {
    const doc = mentionDoc({ id: "5b10ac8d82e05b22cc7d4ef5", text: "@Ada" })
    adfToMarkdown(doc, undefined, { mentions: "text" })

    expect(adfToMarkdown(doc)).toBe("@[5b10ac8d82e05b22cc7d4ef5]")
  })

  it("falls back to the display text without an id, not doubling the @", () => {
    expect(adfToMarkdown(mentionDoc({ text: "@Ada" }))).toBe("@Ada")
    expect(adfToMarkdown(mentionDoc({ text: "Ada" }))).toBe("@Ada")
  })
})

describe("markdownToAdf mentions", () => {
  type Node = {
    type: string
    attrs?: Record<string, unknown>
    content?: Node[]
    text?: string
    marks?: { type: string }[]
  }
  const ADA = "557058:f58131cb-b67d-43c7-b30d-6b58d40bd077"
  const people: Record<string, MentionTarget> = {
    "Ada Lovelace": { id: ADA, text: "@Ada Lovelace" },
  }
  const mention = (name: string) => people[name]
  const inlineOf = (md: string) =>
    (markdownToAdf(md, { mention }).content as Node[])[0]?.content

  it("takes @[accountId] literally, with no lookup", () => {
    const looked: string[] = []
    const nodes = (
      markdownToAdf("ping @[5b10ac8d82e05b22cc7d4ef5]", {
        mention: (n) => (looked.push(n), undefined),
      }).content as Node[]
    )[0]?.content

    expect(nodes).toEqual([
      { type: "text", text: "ping " },
      { type: "mention", attrs: { id: "5b10ac8d82e05b22cc7d4ef5" } },
    ])
    expect(looked).toEqual([])
  })

  it("resolves @[Display Name] through the lookup", () => {
    expect(inlineOf("cc @[Ada Lovelace], thanks")).toEqual([
      { type: "text", text: "cc " },
      { type: "mention", attrs: { id: ADA, text: "@Ada Lovelace" } },
      { type: "text", text: ", thanks" },
    ])
  })

  it("leaves an unresolved name as text", () => {
    expect(markdownToAdf("cc @[Ada Lovelace]").content).toEqual([
      {
        type: "paragraph",
        content: [{ type: "text", text: "cc @[Ada Lovelace]" }],
      },
    ])
  })

  it("keeps an email, a package name and a bare @word as text", () => {
    const md = "mail ada@acme.example, install @kud/jira, thanks @ada"

    expect(inlineOf(md)).toEqual([{ type: "text", text: md }])
  })

  it("keeps a mention inside a code span or a fence as text", () => {
    expect(inlineOf("run `@[Ada Lovelace]`")).toEqual([
      { type: "text", text: "run " },
      { type: "text", text: "@[Ada Lovelace]", marks: [{ type: "code" }] },
    ])
    expect(
      JSON.stringify(markdownToAdf("```\n@[Ada Lovelace]\n```", { mention })),
    ).not.toContain('"mention"')
  })

  it("keeps an @ inside a link as part of the link", () => {
    expect(inlineOf("see https://acme.example/@ada")).toEqual([
      { type: "text", text: "see " },
      {
        type: "text",
        text: "https://acme.example/@ada",
        marks: [{ type: "link", attrs: { href: "https://acme.example/@ada" } }],
      },
    ])
    expect(
      JSON.stringify(
        markdownToAdf("[@[Ada Lovelace]](https://acme.example)", { mention }),
      ),
    ).not.toContain('"mention"')
  })

  it("does not read @[x] after a word character as a mention", () => {
    expect(inlineOf("x@[Ada Lovelace]")).toEqual([
      { type: "text", text: "x@[Ada Lovelace]" },
    ])
  })

  it("mentions inside bold, lists and table cells, without marks", () => {
    const json = markdownToAdf(
      "**hi @[Ada Lovelace]**\n\n- @[Ada Lovelace]\n\n| who |\n|---|\n| @[Ada Lovelace] |",
      { mention },
    )
    const mentions = JSON.stringify(json).match(/"type":"mention"/g)

    expect(mentions).toHaveLength(3)
    expect(inlineOf("**hi @[Ada Lovelace]**")?.[1]).toEqual({
      type: "mention",
      attrs: { id: ADA, text: "@Ada Lovelace" },
    })
  })

  it("round-trips through adfToMarkdown as @[accountId]", () => {
    const md = `cc @[${ADA}] please`

    expect(adfToMarkdown(markdownToAdf(md))).toBe(md)
    expect(
      adfToMarkdown(markdownToAdf("cc @[Ada Lovelace] please", { mention })),
    ).toBe(md)
  })

  it("lists the display names to resolve, once each, skipping ids and code", () => {
    expect(
      mentionNames(
        "@[Ada Lovelace] and @[Grace Hopper]\n`@[Linus]`\n@[Ada Lovelace] @[5b10ac8d82e05b22cc7d4ef5] ada@acme.example",
      ),
    ).toEqual(["Ada Lovelace", "Grace Hopper"])
  })

  it("recognises both account id shapes and nothing else", () => {
    expect(isAccountId("5b10ac8d82e05b22cc7d4ef5")).toBe(true)
    expect(isAccountId(ADA)).toBe(true)
    expect(isAccountId("Ada Lovelace")).toBe(false)
    expect(isAccountId("ACME-123")).toBe(false)
  })
})

describe("markdownToAdf", () => {
  it("splits blank-line-separated blocks into paragraphs", () => {
    const doc = markdownToAdf("one\n\ntwo")

    expect(doc.content).toHaveLength(2)
    expect(doc).toMatchObject({ type: "doc", version: 1 })
  })

  it("keeps a fenced code block intact, language and all", () => {
    const [block] = markdownToAdf("```ts\nconst a = 1\n```").content as [
      Record<string, unknown>,
    ]

    expect(block).toMatchObject({
      type: "codeBlock",
      attrs: { language: "ts" },
      content: [{ type: "text", text: "const a = 1" }],
    })
  })

  it("turns a dash list into a bulletList", () => {
    const [block] = markdownToAdf("- one\n- two").content as [
      { type: string; content: unknown[] },
    ]

    expect(block.type).toBe("bulletList")
    expect(block.content).toHaveLength(2)
  })

  it("marks code spans and links inside a paragraph", () => {
    const [block] = markdownToAdf("run `npm ci` see [docs](https://x.test)")
      .content as [{ content: { text: string; marks?: { type: string }[] }[] }]

    expect(block.content.find((n) => n.text === "npm ci")?.marks).toEqual([
      { type: "code" },
    ])
    expect(block.content.find((n) => n.text === "docs")?.marks?.[0]?.type).toBe(
      "link",
    )
  })

  it("survives a round trip through the renderer", () => {
    expect(adfToMarkdown(markdownToAdf("# Title\n\nsome text"))).toBe(
      "# Title\n\nsome text",
    )
  })
})

type Task = {
  type: string
  attrs: { localId: string; state: string }
  content: { type: string; text: string; marks?: { type: string }[] }[]
}
type TaskList = { type: string; attrs: { localId: string }; content: Task[] }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

describe("markdownToAdf task lists", () => {
  it("turns checkbox items into one taskList of taskItems", () => {
    const [list] = markdownToAdf(
      "- [ ] water the ferns\n- [x] feed the cat\n- [X] fold the laundry",
    ).content as [TaskList]

    expect(list.type).toBe("taskList")
    expect(list.content.map((t) => t.type)).toEqual([
      "taskItem",
      "taskItem",
      "taskItem",
    ])
    expect(list.content.map((t) => t.attrs.state)).toEqual([
      "TODO",
      "DONE",
      "DONE",
    ])
    expect(list.content[0]?.content).toEqual([
      { type: "text", text: "water the ferns" },
    ])
  })

  it("gives the list and every item its own UUID localId", () => {
    const [list] = markdownToAdf("- [ ] one\n- [ ] two").content as [TaskList]
    const ids = [
      list.attrs.localId,
      ...list.content.map((t) => t.attrs.localId),
    ]

    ids.forEach((id) => expect(id).toMatch(UUID))
    expect(new Set(ids).size).toBe(ids.length)
  })

  it("splits a mixed list into taskList and bulletList runs", () => {
    const blocks = markdownToAdf(
      "- [ ] buy flour\n- [x] buy eggs\n- remember the bag\n- [ ] bake",
    ).content as { type: string; content: unknown[] }[]

    expect(blocks.map((b) => [b.type, b.content.length])).toEqual([
      ["taskList", 2],
      ["bulletList", 1],
      ["taskList", 1],
    ])
  })

  it("keeps code spans and links inside a task", () => {
    const [list] = markdownToAdf(
      "- [ ] run `make tidy` then read [the guide](https://example.test/guide)",
    ).content as [TaskList]
    const content = list.content[0]?.content ?? []

    expect(content.find((n) => n.text === "make tidy")?.marks).toEqual([
      { type: "code" },
    ])
    expect(content.find((n) => n.text === "the guide")?.marks?.[0]?.type).toBe(
      "link",
    )
  })

  it("leaves an empty checkbox item with no content rather than empty text", () => {
    const [list] = markdownToAdf("- [ ]").content as [TaskList]

    expect(list.content[0]?.content).toEqual([])
  })

  it("leaves a bracket pair that does not open the item as text", () => {
    const [list] = markdownToAdf("- tick [ ] when done").content as [
      {
        type: string
        content: { content: { content: { text: string }[] }[] }[]
      },
    ]
    const [para] = markdownToAdf("[ ] is just text here").content as [
      { type: string; content: { text: string }[] },
    ]

    expect(list.type).toBe("bulletList")
    expect(list.content[0]?.content[0]?.content[0]?.text).toBe(
      "tick [ ] when done",
    )
    expect(para.type).toBe("paragraph")
    expect(para.content[0]?.text).toBe("[ ] is just text here")
  })

  it("survives a round trip through the renderer", () => {
    const markdown = "- [ ] water the ferns\n- [x] feed the cat\n- bring snacks"

    expect(adfToMarkdown(markdownToAdf(markdown))).toBe(
      "- [ ] water the ferns\n- [x] feed the cat\n\n- bring snacks",
    )
  })
})

describe("adfToMarkdown task lists", () => {
  it("renders nested task lists indented under their parent", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "taskList",
          attrs: { localId: "a" },
          content: [
            {
              type: "taskItem",
              attrs: { localId: "b", state: "TODO" },
              content: [{ type: "text", text: "pack" }],
            },
            {
              type: "taskList",
              attrs: { localId: "c" },
              content: [
                {
                  type: "taskItem",
                  attrs: { localId: "d", state: "DONE" },
                  content: [{ type: "text", text: "socks" }],
                },
              ],
            },
          ],
        },
      ],
    }

    expect(adfToMarkdown(doc)).toBe("- [ ] pack\n  - [x] socks")
  })
})

type Text = {
  type: string
  text: string
  marks?: { type: string; attrs?: { href?: string } }[]
}
type Block = {
  type: string
  attrs?: Record<string, unknown>
  content: Text[]
}

const SITE = "https://acme.example.net"
const para = (markdown: string, baseUrl?: string): Text[] =>
  (markdownToAdf(markdown, { baseUrl }).content as [Block])[0].content
const hrefOf = (nodes: Text[], text: string): string | undefined =>
  nodes.find((n) => n.text === text)?.marks?.find((m) => m.type === "link")
    ?.attrs?.href

describe("markdownToAdf code", () => {
  it("gives a fenced block its language", () => {
    const [block] = markdownToAdf("```ts\nconst a = 1\n```").content as [Block]

    expect(block).toEqual({
      type: "codeBlock",
      attrs: { language: "ts" },
      content: [{ type: "text", text: "const a = 1" }],
    })
  })

  it("leaves attrs off a fence with no language", () => {
    const [block] = markdownToAdf("```\nplain\n```").content as [Block]

    expect(block.type).toBe("codeBlock")
    expect(block.attrs).toBeUndefined()
  })

  it("keeps a fence whole across blank lines, prose either side", () => {
    const blocks = markdownToAdf(
      "before\n\n```py\nfirst()\n\nsecond()\n```\n\nafter",
    ).content as Block[]

    expect(blocks.map((b) => b.type)).toEqual([
      "paragraph",
      "codeBlock",
      "paragraph",
    ])
    expect(blocks[1]?.content[0]?.text).toBe("first()\n\nsecond()")
  })

  it("keeps a checkbox, bold and a link inside a fence literal", () => {
    const code = "- [ ] not a task\n**not bold** SHOP-1 https://example.test"
    const [block] = markdownToAdf("```md\n" + code + "\n```", { baseUrl: SITE })
      .content as [Block]

    expect(block.type).toBe("codeBlock")
    expect(block.content).toEqual([{ type: "text", text: code }])
  })

  it("marks inline backticks as code and parses nothing inside them", () => {
    const nodes = para("use `**raw** SHOP-1 https://x.test` here", SITE)

    expect(nodes).toEqual([
      { type: "text", text: "use " },
      {
        type: "text",
        text: "**raw** SHOP-1 https://x.test",
        marks: [{ type: "code" }],
      },
      { type: "text", text: " here" },
    ])
  })

  it("puts inline code inside a task item", () => {
    const [list] = markdownToAdf("- [ ] run `npm ci` first").content as [
      { content: { content: Text[] }[] },
    ]

    expect(list.content[0]?.content).toEqual([
      { type: "text", text: "run " },
      { type: "text", text: "npm ci", marks: [{ type: "code" }] },
      { type: "text", text: " first" },
    ])
  })
})

describe("markdownToAdf bold", () => {
  it("turns **x** into the strong mark", () => {
    expect(para("a **bold** move")).toEqual([
      { type: "text", text: "a " },
      { type: "text", text: "bold", marks: [{ type: "strong" }] },
      { type: "text", text: " move" },
    ])
  })

  it("keeps a code span inside bold as code alone", () => {
    const nodes = para("**see `cfg` now**")

    expect(nodes.find((n) => n.text === "cfg")?.marks).toEqual([
      { type: "code" },
    ])
    expect(nodes.find((n) => n.text === "see ")?.marks).toEqual([
      { type: "strong" },
    ])
  })

  it("bolds text inside a task item", () => {
    const [list] = markdownToAdf("- [x] **ship** it").content as [
      { content: { content: Text[] }[] },
    ]

    expect(list.content[0]?.content[0]).toEqual({
      type: "text",
      text: "ship",
      marks: [{ type: "strong" }],
    })
  })
})

describe("markdownToAdf links", () => {
  it("links a [label](url)", () => {
    expect(
      hrefOf(para("read [the notes](https://example.test/n)"), "the notes"),
    ).toBe("https://example.test/n")
  })

  it("links a bare URL, leaving trailing punctuation outside", () => {
    const nodes = para("see https://example.test/a?b=1.")

    expect(hrefOf(nodes, "https://example.test/a?b=1")).toBe(
      "https://example.test/a?b=1",
    )
    expect(nodes.at(-1)).toEqual({ type: "text", text: "." })
  })

  it("links owner/repo#N to the GitHub issue, keeping the text", () => {
    expect(
      hrefOf(para("fixed in acme/widgets#42 today"), "acme/widgets#42"),
    ).toBe("https://github.com/acme/widgets/issues/42")
  })

  it("links a bare issue key to the configured site", () => {
    expect(hrefOf(para("blocks SHOP-123, sadly", `${SITE}/`), "SHOP-123")).toBe(
      `${SITE}/browse/SHOP-123`,
    )
  })

  it("leaves issue keys as text when no site is configured", () => {
    expect(para("blocks SHOP-123")).toEqual([
      { type: "text", text: "blocks SHOP-123" },
    ])
  })

  it.each([
    "UTF-8",
    "ISO-8601",
    "SHA-256",
    "RFC-9110",
    "TLS-1",
    "HTTP-2",
    "CVE-2031-4242",
  ])("does not link the standard %s", (standard) => {
    const nodes = para(`encoded as ${standard} here`, SITE)

    expect(nodes.some((n) => n.marks?.length)).toBe(false)
    expect(nodes.map((n) => n.text).join("")).toBe(
      `encoded as ${standard} here`,
    )
  })

  it("does not link a key inside a URL or an existing link", () => {
    const nodes = para(
      "open https://tracker.example.test/SHOP-9 or [SHOP-8](https://example.test/x)",
      SITE,
    )

    expect(hrefOf(nodes, "https://tracker.example.test/SHOP-9")).toBe(
      "https://tracker.example.test/SHOP-9",
    )
    expect(hrefOf(nodes, "SHOP-8")).toBe("https://example.test/x")
    expect(nodes.filter((n) => n.marks)).toHaveLength(2)
  })

  it("does not read a path segment as a GitHub ref", () => {
    const nodes = para("see docs/guide/setup#3 for details")

    expect(nodes.some((n) => n.marks)).toBe(false)
  })
})

describe("markdownToAdf line structure", () => {
  type Node = {
    type: string
    attrs?: Record<string, unknown>
    content?: Node[]
    text?: string
  }
  const content = (md: string) => markdownToAdf(md).content as Node[]

  it("reads a heading with text right under it as heading then paragraph", () => {
    expect(content("### Goal\nSome text.\n")).toEqual([
      {
        type: "heading",
        attrs: { level: 3 },
        content: [{ type: "text", text: "Goal" }],
      },
      { type: "paragraph", content: [{ type: "text", text: "Some text." }] },
    ])
  })

  it("keeps the emoji in a heading", () => {
    const [heading] = content("## 🎯 Goal\nShip it")

    expect(heading).toEqual({
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "🎯 Goal" }],
    })
  })

  it("turns single newlines in a paragraph into hardBreaks", () => {
    expect(content("line one\nline two")).toEqual([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "line one" },
          { type: "hardBreak" },
          { type: "text", text: "line two" },
        ],
      },
    ])
  })

  it("never leaves a raw newline inside a text node", () => {
    const json = JSON.stringify(
      markdownToAdf("# A\nb **bold\nwrap** c\n- x\n- y\n1. one\n2. two"),
    )

    expect(json).not.toContain("\\n")
  })

  it("splits a heading, a paragraph and lists that share a block", () => {
    const nodes = content(
      "## Steps\nDo this:\n- one\n- two\n1. first\n2. second",
    )

    expect(nodes.map((n) => n.type)).toEqual([
      "heading",
      "paragraph",
      "bulletList",
      "orderedList",
    ])
    expect(nodes[2]?.content).toHaveLength(2)
    expect(nodes[3]?.content).toHaveLength(2)
  })

  it("keeps bold that wraps a line, split around the hardBreak", () => {
    const [p] = content("**bold\nwrap**")

    expect(p?.content).toEqual([
      { type: "text", text: "bold", marks: [{ type: "strong" }] },
      { type: "hardBreak" },
      { type: "text", text: "wrap", marks: [{ type: "strong" }] },
    ])
  })

  it("links an issue key in a heading given the site", () => {
    const [heading] = markdownToAdf("### SHOP-1234\ntext", {
      baseUrl: "https://acme.atlassian.net",
    }).content as Node[]

    expect(heading?.content?.[0]).toMatchObject({
      text: "SHOP-1234",
      marks: [
        {
          type: "link",
          attrs: { href: "https://acme.atlassian.net/browse/SHOP-1234" },
        },
      ],
    })
  })
})

describe("markdownToAdf tables", () => {
  type Node = {
    type: string
    attrs?: Record<string, unknown>
    content?: Node[]
    text?: string
    marks?: { type: string; attrs?: Record<string, unknown> }[]
  }
  const content = (md: string) =>
    markdownToAdf(md, { baseUrl: "https://acme.example" }).content as Node[]
  /** Each row as its cells' plain text, for shape assertions. */
  const grid = (table: Node | undefined) =>
    (table?.content ?? []).map((row) =>
      (row.content ?? []).map((cell) =>
        (cell.content?.[0]?.content ?? []).map((t) => t.text).join(""),
      ),
    )

  const status = [
    "| Ticket | Owner | State |",
    "|---|:---:|--:|",
    "| ACME-123 | **Ada** | `done` |",
    "| ACME-124 | [Grace](https://acme.example/grace) | open |",
    "| ACME-125 | Linus | blocked |",
  ].join("\n")

  it("turns a GFM table into table, tableRow, tableHeader and tableCell", () => {
    const [table] = content(status)

    expect(table?.type).toBe("table")
    expect(table?.content).toHaveLength(4)
    expect(table?.content?.every((r) => r.type === "tableRow")).toBe(true)
    expect(table?.content?.[0]?.content?.map((c) => c.type)).toEqual([
      "tableHeader",
      "tableHeader",
      "tableHeader",
    ])
    expect(
      table?.content?.slice(1).flatMap((r) => r.content?.map((c) => c.type)),
    ).toEqual(Array(9).fill("tableCell"))
    expect(
      table?.content?.every((r) =>
        r.content?.every((c) => c.content?.[0]?.type === "paragraph"),
      ),
    ).toBe(true)
    expect(grid(table)).toEqual([
      ["Ticket", "Owner", "State"],
      ["ACME-123", "Ada", "done"],
      ["ACME-124", "Grace", "open"],
      ["ACME-125", "Linus", "blocked"],
    ])
  })

  it("keeps bold, code, links and issue keys inside cells", () => {
    const [table] = content(status)
    const cell = (r: number, c: number) =>
      table?.content?.[r]?.content?.[c]?.content?.[0]?.content?.[0]

    expect(cell(1, 0)).toEqual({
      type: "text",
      text: "ACME-123",
      marks: [
        {
          type: "link",
          attrs: { href: "https://acme.example/browse/ACME-123" },
        },
      ],
    })
    expect(cell(1, 1)).toEqual({
      type: "text",
      text: "Ada",
      marks: [{ type: "strong" }],
    })
    expect(cell(1, 2)).toEqual({
      type: "text",
      text: "done",
      marks: [{ type: "code" }],
    })
    expect(cell(2, 1)).toEqual({
      type: "text",
      text: "Grace",
      marks: [{ type: "link", attrs: { href: "https://acme.example/grace" } }],
    })
  })

  it("ignores alignment colons and leaves no pipe as text", () => {
    const json = JSON.stringify(content(status))

    expect(json).not.toContain("|")
    expect(json).not.toContain(":--")
  })

  it("keeps the paragraphs around a table, with or without blank lines", () => {
    const spaced = content(`Status for **ACME**:\n\n${status}\n\nThat is all.`)
    const tight = content(`Status for **ACME**:\n${status}\nThat is all.`)

    for (const nodes of [spaced, tight]) {
      expect(nodes.map((n) => n.type)).toEqual([
        "paragraph",
        "table",
        "paragraph",
      ])
      expect(grid(nodes[1])).toHaveLength(4)
    }
  })

  it("reads an escaped pipe or a pipe in a code span as text, not a column", () => {
    const [table] = content(
      [
        "| Command | Meaning |",
        "| --- | --- |",
        "| `a || b` | either |",
        "| a \\| b | literal |",
      ].join("\n"),
    )

    expect(grid(table)).toEqual([
      ["Command", "Meaning"],
      ["a || b", "either"],
      ["a | b", "literal"],
    ])
    expect(
      table?.content?.[1]?.content?.[0]?.content?.[0]?.content?.[0],
    ).toEqual({ type: "text", text: "a || b", marks: [{ type: "code" }] })
  })

  it("leaves a line with pipes but no delimiter row as a paragraph", () => {
    expect(content("run `ls | wc -l` or pick a | b | c\nnext line")).toEqual([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "run " },
          { type: "text", text: "ls | wc -l", marks: [{ type: "code" }] },
          { type: "text", text: " or pick a | b | c" },
          { type: "hardBreak" },
          { type: "text", text: "next line" },
        ],
      },
    ])
  })

  it("is not a table when the delimiter row has a different width", () => {
    expect(content("| a | b |\n| --- |").map((n) => n.type)).toEqual([
      "paragraph",
    ])
  })

  it("pads short rows and cuts long ones to the header's width", () => {
    const [table] = content("| a | b |\n|---|---|\n| 1 |\n| 1 | 2 | 3 |")

    expect(grid(table)).toEqual([
      ["a", "b"],
      ["1", ""],
      ["1", "2"],
    ])
    expect(table?.content?.[1]?.content?.[1]).toEqual({
      type: "tableCell",
      attrs: {},
      content: [{ type: "paragraph", content: [] }],
    })
  })

  it("reads back through adfToMarkdown as the same table", () => {
    const md = "| a | b |\n| --- | --- |\n| x \\| y | **z** |"

    expect(adfToMarkdown(markdownToAdf(md))).toBe(md)
  })
})
