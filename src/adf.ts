import { randomUUID } from "node:crypto"

type AdfNode = {
  type?: string
  text?: string
  content?: AdfNode[]
  attrs?: Record<string, unknown>
  marks?: { type: string; attrs?: Record<string, unknown> }[]
}

const markUp = (text: string, marks: AdfNode["marks"]): string =>
  (marks ?? []).reduce((acc, mark) => {
    if (mark.type === "code") return `\`${acc}\``
    if (mark.type === "strong") return `**${acc}**`
    if (mark.type === "em") return `_${acc}_`
    if (mark.type === "strike") return `~~${acc}~~`
    if (mark.type === "link") return `[${acc}](${mark.attrs?.["href"] ?? ""})`
    return acc
  }, text)

export type MediaResolver = (id: string) => string | undefined

let resolveMedia: MediaResolver = () => undefined

export type AdfToMarkdownOptions = {
  /**
   * How a mention is written. `id` (the default) gives `@[accountId]`, which
   * `markdownToAdf` reads back as the same person; `text` gives the
   * `@Display Name` Jira stored, for output a person reads.
   */
  mentions?: "id" | "text"
}

let mentionStyle: NonNullable<AdfToMarkdownOptions["mentions"]> = "id"

const children = (node: AdfNode, sep = ""): string =>
  (node.content ?? []).map(render).join(sep)

const listItems = (node: AdfNode, bullet: (i: number) => string): string =>
  (node.content ?? [])
    .map((item, i) => {
      const body = children(item, "\n\n").trim()
      const [first = "", ...rest] = body.split("\n")
      const marker = bullet(i)
      const indent = " ".repeat(marker.length)
      return [
        `${marker}${first}`,
        ...rest.map((l) => (l ? `${indent}${l}` : l)),
      ].join("\n")
    })
    .join("\n")

/** A table row rendered as a pipe row; the header separator is added by the caller. */
const row = (node: AdfNode): string =>
  `| ${(node.content ?? []).map((cell) => children(cell, " ").trim().replace(/\n+/g, " ").replace(/\|/g, "\\|")).join(" | ")} |`

const renderTable = (node: AdfNode): string => {
  const rows = node.content ?? []
  if (rows.length === 0) return ""
  const isHeader = (r: AdfNode): boolean =>
    (r.content ?? []).some((c) => c.type === "tableHeader")
  const [first] = rows
  const rendered = rows.map(row)
  if (first && isHeader(first)) {
    const columns = (first.content ?? []).length
    rendered.splice(1, 0, `|${" --- |".repeat(columns)}`)
  }
  return rendered.join("\n")
}

const render = (node: AdfNode): string => {
  switch (node.type) {
    case "doc":
      return children(node, "\n\n")
    case "paragraph":
      return children(node)
    case "text":
      return markUp(node.text ?? "", node.marks)
    case "hardBreak":
      return "\n"
    case "heading":
      return `${"#".repeat(Number(node.attrs?.["level"] ?? 1))} ${children(node)}`
    case "bulletList":
      return listItems(node, () => "- ")
    case "orderedList":
      return listItems(
        node,
        (i) => `${Number(node.attrs?.["order"] ?? 1) + i}. `,
      )
    case "taskList":
      return (node.content ?? [])
        .map((item) =>
          item.type === "taskList"
            ? render(item)
                .split("\n")
                .map((l) => `  ${l}`)
                .join("\n")
            : `- [${item.attrs?.["state"] === "DONE" ? "x" : " "}] ${children(item)}`.trimEnd(),
        )
        .join("\n")
    case "codeBlock":
      return `\`\`\`${node.attrs?.["language"] ?? ""}\n${children(node)}\n\`\`\``
    case "blockquote":
      return children(node, "\n\n")
        .split("\n")
        .map((l) => `> ${l}`)
        .join("\n")
    case "panel":
      return `> [!${String(node.attrs?.["panelType"] ?? "note").toUpperCase()}]\n${children(
        node,
        "\n\n",
      )
        .split("\n")
        .map((l) => `> ${l}`)
        .join("\n")}`
    case "rule":
      return "---"
    case "table":
      return renderTable(node)
    case "mediaSingle":
    case "mediaGroup":
      return children(node, "\n")
    case "media": {
      // `alt` is the filename Jira stored; the id is a media-platform UUID that
      // means nothing to a reader and does not match the attachment id either.
      const alt = node.attrs?.["alt"]
      if (typeof alt === "string" && alt) return `[attachment: ${alt}]`
      const id = String(node.attrs?.["id"] ?? "")
      const name = resolveMedia(id)
      return name ? `[attachment: ${name}]` : `[attachment: ${id || "unknown"}]`
    }
    case "mention": {
      // The account id is what `markdownToAdf` reads back as the same person,
      // so it wins over the display text: a name can be ambiguous, an id not.
      const id = node.attrs?.["id"]
      const hasText =
        typeof node.attrs?.["text"] === "string" && node.attrs["text"]
      if (typeof id === "string" && id && !(mentionStyle === "text" && hasText))
        return `@[${id}]`
      // Jira stores the display text with its own leading @ most of the time,
      // but not always, so normalise rather than assume either way.
      const label = String(node.attrs?.["text"] ?? "")
      return label.startsWith("@") ? label : `@${label}`
    }
    case "emoji":
      return String(node.attrs?.["text"] ?? node.attrs?.["shortName"] ?? "")
    case "date":
      return String(node.attrs?.["timestamp"] ?? "")
    case "status":
      return `[${String(node.attrs?.["text"] ?? "").toUpperCase()}]`
    case "inlineCard":
      return String(node.attrs?.["url"] ?? "")
    default:
      return children(node, "\n\n")
  }
}

/**
 * Atlassian Document Format to Markdown. Deliberately stops at Markdown rather
 * than emitting ANSI: rendering is the surface's job, so a TUI, a pager and a
 * `--json` consumer all get the same text and only one of them styles it.
 */
export const adfToMarkdown = (
  doc: unknown,
  media?: MediaResolver,
  options: AdfToMarkdownOptions = {},
): string => {
  if (typeof doc === "string") return doc
  if (!doc || typeof doc !== "object") return ""
  const previous = { resolveMedia, mentionStyle }
  resolveMedia = media ?? (() => undefined)
  mentionStyle = options.mentions ?? "id"
  try {
    return render(doc as AdfNode)
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  } finally {
    resolveMedia = previous.resolveMedia
    mentionStyle = previous.mentionStyle
  }
}

type AdfDoc = { type: "doc"; version: 1; content: unknown[] }

type Mark = { type: string; attrs?: Record<string, unknown> }
type TextNode = { type: "text"; text: string; marks?: Mark[] }
type MentionNode = { type: "mention"; attrs: { id: string; text?: string } }
type InlineNode = TextNode | MentionNode

/** Who a `@[Display Name]` mention points at; `text` is shown in Jira and carries its leading `@`. */
export type MentionTarget = { id: string; text?: string }

/**
 * Looks up the person behind a `@[Display Name]`. Synchronous on purpose: the
 * converter stays pure, so a caller that needs the network resolves every
 * name first (see `mentionNames`) and hands over a lookup into its results.
 */
export type MentionResolver = (name: string) => MentionTarget | undefined

export type MarkdownToAdfOptions = {
  /** The Jira site, e.g. `https://acme.atlassian.net`; bare issue keys link to it. Without it they stay text. */
  baseUrl?: string
  /** Resolves `@[Display Name]`. Without it, or when it returns nothing, the mention stays text. `@[accountId]` never needs it. */
  mention?: MentionResolver
}

let site: string | undefined
let resolveMention: MentionResolver | undefined

/**
 * Atlassian account ids: the 24-hex legacy form, or `<prefix>:<uuid>` as in
 * `557058:f58131cb-…`. Anything else inside `@[…]` is a display name.
 */
const ACCOUNT_ID =
  /^(?:[0-9a-f]{24}|[\w-]+:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

export const isAccountId = (value: string): boolean => ACCOUNT_ID.test(value)

/**
 * Prefixes that read like issue keys but are standards and versions. A real
 * project could use one of these keys, but `UTF-8` in prose is far likelier.
 */
const NOT_ISSUE_KEYS = new Set([
  "AES",
  "ANSI",
  "BASE",
  "CRC",
  "CVE",
  "CWE",
  "DDR",
  "ECMA",
  "EN",
  "ES",
  "FIPS",
  "GHSA",
  "GMT",
  "HTTP",
  "HTTPS",
  "IEC",
  "IEEE",
  "IPV",
  "ISO",
  "MD",
  "NIST",
  "PCI",
  "PEP",
  "RFC",
  "RSA",
  "SHA",
  "SOC",
  "SSL",
  "TLS",
  "USB",
  "UTC",
  "UTF",
  "WCAG",
  "WPA",
])

const INLINE = new RegExp(
  [
    /`([^`]+)`/.source,
    // A label may hold one level of brackets, so `[@[Ada]](url)` stays a link.
    /\[((?:[^[\]]|\[[^[\]]*\])+)\]\(([^)\s]+)\)/.source,
    /\*\*(?=\S)([\s\S]+?)\*\*/.source,
    /(https?:\/\/[^\s<>()[\]`]+)/.source,
    /(?<![\w/.#-])([A-Za-z0-9][\w.-]*\/[\w.-]+#\d+)(?!\w)/.source,
    /(?<![\w/.#-])([A-Z][A-Z0-9]+)-(\d+)(?![\w-])/.source,
    // `@[…]` only, never a bare `@word`: emails, `@scope/package` names and
    // handles stay text. Not after a word character or another `@`, and not
    // followed by `(`, which would make it a link label.
    /(?<![\w@])@\[([^\]\n]+)\](?!\()/.source,
  ].join("|"),
  "g",
)

const link = (text: string, href: string): TextNode => ({
  type: "text",
  text,
  marks: [{ type: "link", attrs: { href } }],
})

/**
 * Inline Markdown to ADF text nodes. Nothing inside a code span is parsed
 * further, and a URL or a `[label](href)` swallows any key or ref in it, so
 * neither is linked twice.
 */
const inline = (text: string): InlineNode[] => {
  const nodes: InlineNode[] = []
  const plain = (s: string): void => {
    if (!s) return
    const last = nodes.at(-1)
    if (last?.type === "text" && !last.marks) last.text += s
    else nodes.push({ type: "text", text: s })
  }
  let cursor = 0

  for (const m of text.matchAll(INLINE)) {
    const at = m.index
    let end = at + m[0].length
    const [, code, label, href, strong, url, ref, project, number, mention] = m

    if (at < cursor) continue
    plain(text.slice(cursor, at))

    if (code !== undefined) {
      nodes.push({ type: "text", text: code, marks: [{ type: "code" }] })
    } else if (label !== undefined && href !== undefined) {
      nodes.push(link(label, href))
    } else if (strong !== undefined) {
      // ADF lets `code` share a node with `link` only, so a code span inside
      // bold stays code rather than gaining a mark Jira would reject.
      // A mention takes no marks, so it passes through bold untouched.
      for (const node of inline(strong)) {
        if (
          node.type === "mention" ||
          node.marks?.some((mk) => mk.type === "code")
        )
          nodes.push(node)
        else
          nodes.push({
            ...node,
            marks: [...(node.marks ?? []), { type: "strong" }],
          })
      }
    } else if (url !== undefined) {
      const trimmed = url.replace(/[.,;:!?'"]+$/, "")
      end = at + trimmed.length
      nodes.push(link(trimmed, trimmed))
    } else if (ref !== undefined) {
      const [repo = "", issue = ""] = ref.split("#")
      nodes.push(link(ref, `https://github.com/${repo}/issues/${issue}`))
    } else if (project !== undefined && number !== undefined) {
      const key = `${project}-${number}`
      if (site && !NOT_ISSUE_KEYS.has(project))
        nodes.push(link(key, `${site}/browse/${key}`))
      else plain(key)
    } else if (mention !== undefined) {
      const who = mention.trim()
      const target = isAccountId(who)
        ? { id: who }
        : who
          ? resolveMention?.(who)
          : undefined
      if (target)
        nodes.push({
          type: "mention",
          attrs: target.text
            ? { id: target.id, text: target.text }
            : { id: target.id },
        })
      else plain(m[0])
    }
    cursor = end
  }

  plain(text.slice(cursor))
  return nodes
}

const BULLET = /^\s*[-*]\s+/
const TASK = /^\s*[-*]\s+\[([ xX])\](?:\s+(.*))?$/

const taskItem = (line: string): unknown => {
  const [, mark = " ", text = ""] = line.match(TASK) ?? []
  return {
    type: "taskItem",
    attrs: { localId: randomUUID(), state: mark === " " ? "TODO" : "DONE" },
    content: inline(text),
  }
}

const bulletItem = (line: string): unknown => ({
  type: "listItem",
  content: [{ type: "paragraph", content: inline(line.replace(BULLET, "")) }],
})

/**
 * A dash list, split into runs: consecutive `- [ ]`/`- [x]` lines become one
 * taskList, the plain bullets between them stay a bulletList. Jira has no list
 * that holds both, so a mixed list comes out as alternating siblings.
 */
const bulletRuns = (lines: string[]): unknown[] => {
  const runs: { task: boolean; lines: string[] }[] = []
  for (const line of lines) {
    const task = TASK.test(line)
    const last = runs.at(-1)
    if (last?.task === task) last.lines.push(line)
    else runs.push({ task, lines: [line] })
  }
  return runs.map((run) =>
    run.task
      ? {
          type: "taskList",
          attrs: { localId: randomUUID() },
          content: run.lines.map(taskItem),
        }
      : { type: "bulletList", content: run.lines.map(bulletItem) },
  )
}

const ORDERED = /^\s*\d+[.)]\s+/
const HEADING = /^(#{1,6})\s+(.*)$/

/**
 * A paragraph's single newlines become hardBreaks. Inline marks are read over
 * the whole paragraph first, so bold that wraps a line still closes.
 */
const paragraph = (lines: string[]): unknown => ({
  type: "paragraph",
  content: inline(lines.join("\n")).flatMap((node): unknown[] =>
    node.type === "mention"
      ? [node]
      : node.text
          .split("\n")
          .flatMap((part, i): unknown[] => [
            ...(i > 0 ? [{ type: "hardBreak" }] : []),
            ...(part ? [{ ...node, text: part }] : []),
          ]),
  ),
})

const orderedList = (lines: string[]): unknown => ({
  type: "orderedList",
  content: lines.map((l) => ({
    type: "listItem",
    content: [{ type: "paragraph", content: inline(l.replace(ORDERED, "")) }],
  })),
})

/**
 * A GFM table row split into its cells. An escaped `\|` is a literal pipe, and
 * so is a pipe inside a code span: GitHub would split there, but a pipe in
 * code is almost always meant as code. One leading and one trailing pipe are
 * optional edges, not empty cells.
 */
const cellsOf = (line: string): string[] => {
  const cells: string[] = []
  let cell = ""
  let ticks = 0
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === "\\" && line[i + 1] === "|") {
      cell += "|"
      i++
    } else if (ch === "`") {
      let run = 0
      while (line[i + run] === "`") run++
      if (ticks === 0) ticks = run
      else if (run === ticks) ticks = 0
      cell += "`".repeat(run)
      i += run - 1
    } else if (ch === "|" && ticks === 0) {
      cells.push(cell)
      cell = ""
    } else cell += ch
  }
  cells.push(cell)
  const trimmed = line.trim()
  if (cells.length > 1 && !cells[0]?.trim() && trimmed.startsWith("|"))
    cells.shift()
  if (cells.length > 1 && !cells.at(-1)?.trim() && trimmed.endsWith("|"))
    cells.pop()
  return cells.map((c) => c.trim())
}

/** Whether a line holds a pipe that is neither escaped nor inside a code span. */
const hasPipe = (line: string): boolean => cellsOf(`x${line}x`).length > 1

/** `|---|:--:|` and friends; the colons set alignment, which Jira cannot store per column. */
const DELIMITER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/

/**
 * A table starts where a row with a pipe sits right above a delimiter row
 * with the same number of columns, as GFM requires; any other line with a
 * pipe in it stays prose.
 */
const tableAt = (lines: string[], i: number): boolean => {
  const header = lines[i] ?? ""
  const delimiter = lines[i + 1] ?? ""
  return (
    hasPipe(header) &&
    delimiter.includes("|") &&
    DELIMITER.test(delimiter) &&
    cellsOf(header).length === cellsOf(delimiter).length
  )
}

type CellType = "tableHeader" | "tableCell"

const tableCell = (type: CellType, text: string): unknown => ({
  type,
  attrs: {},
  // A cell must hold at least one block; an empty paragraph is a valid one.
  content: [{ type: "paragraph", content: inline(text) }],
})

/**
 * The header row becomes `tableHeader` cells, every later row `tableCell`s.
 * Body rows are padded or cut to the header's width, as GFM renders them.
 */
const table = (lines: string[]): unknown => {
  const [header = "", , ...body] = lines
  const columns = cellsOf(header).length
  const tableRow = (line: string, type: CellType): unknown => {
    const cells = cellsOf(line).slice(0, columns)
    while (cells.length < columns) cells.push("")
    return { type: "tableRow", content: cells.map((c) => tableCell(type, c)) }
  }
  return {
    type: "table",
    attrs: { isNumberColumnEnabled: false, layout: "center" },
    content: [
      tableRow(header, "tableHeader"),
      ...body.map((line) => tableRow(line, "tableCell")),
    ],
  }
}

type LineKind = "heading" | "bullet" | "ordered" | "table" | "text"

const kindOf = (line: string): LineKind =>
  HEADING.test(line)
    ? "heading"
    : BULLET.test(line)
      ? "bullet"
      : ORDERED.test(line)
        ? "ordered"
        : "text"

/**
 * One blank-line-separated block, read line by line: a heading is a block on
 * its own even with text right under it, and a run of list lines is a list
 * even with no blank line around it. Markdown written for a terminal rarely
 * puts a blank line after `### Goal`.
 */
const blockToAdf = (block: string): unknown[] => {
  const runs: { kind: LineKind; lines: string[] }[] = []
  const lines = block.split("\n")
  for (let i = 0; i < lines.length; i++) {
    if (tableAt(lines, i)) {
      const rows = lines.slice(i, i + 2)
      i += 2
      while (i < lines.length && hasPipe(lines[i] ?? ""))
        rows.push(lines[i++] ?? "")
      i--
      runs.push({ kind: "table", lines: rows })
      continue
    }
    const line = lines[i] ?? ""
    const kind = kindOf(line)
    const last = runs.at(-1)
    if (last && last.kind === kind && kind !== "heading" && kind !== "table")
      last.lines.push(line)
    else runs.push({ kind, lines: [line] })
  }

  return runs.flatMap((run): unknown[] => {
    if (run.kind === "heading") {
      const [, hashes = "#", text = ""] = run.lines[0]?.match(HEADING) ?? []
      return [
        {
          type: "heading",
          attrs: { level: hashes.length },
          content: inline(text.trim()),
        },
      ]
    }
    if (run.kind === "bullet") return bulletRuns(run.lines)
    if (run.kind === "ordered") return [orderedList(run.lines)]
    if (run.kind === "table") return [table(run.lines)]
    return [paragraph(run.lines)]
  })
}

const codeBlock = (language: string, code: string): unknown => ({
  type: "codeBlock",
  ...(language ? { attrs: { language } } : {}),
  // ADF text nodes must not be empty, so an empty fence carries no content.
  content: code ? [{ type: "text", text: code }] : [],
})

/**
 * Fenced blocks are cut out first, whole, so a blank line inside one does not
 * split it and nothing inside one is read as a list, a task or a mark.
 */
const blocks = (text: string): unknown[] => {
  const out: unknown[] = []
  const prose: string[] = []
  const flush = (): void => {
    out.push(
      ...prose
        .join("\n")
        .split(/\n{2,}/)
        .map((b) => b.trim())
        .filter(Boolean)
        .flatMap(blockToAdf),
    )
    prose.length = 0
  }

  const lines = text.split("\n")
  for (let i = 0; i < lines.length; i++) {
    const open = lines[i]?.match(/^\s*```\s*([\w+#.-]*)\s*$/)
    if (!open) {
      prose.push(lines[i] ?? "")
      continue
    }
    const close = lines.findIndex((l, j) => j > i && /^\s*```\s*$/.test(l))
    const last = close === -1 ? lines.length : close
    flush()
    out.push(codeBlock(open[1] ?? "", lines.slice(i + 1, last).join("\n")))
    i = last
  }
  flush()
  return out
}

/**
 * Markdown to ADF, covering what someone actually types into a comment from a
 * terminal: paragraphs, fenced code, headings, lists and task lists, GFM
 * tables, bold, code spans, links, bare URLs, `owner/repo#N` refs, mentions
 * and, given the site, bare issue keys. Deliberately partial — anything richer
 * is better authored in Jira.
 *
 * Mentions are written `@[accountId]` or `@[Display Name]`; the first is taken
 * literally, the second needs `options.mention`.
 */
export const markdownToAdf = (
  text: string,
  options: MarkdownToAdfOptions = {},
): AdfDoc => {
  const previous = { site, resolveMention }
  site = options.baseUrl?.replace(/\/+$/, "")
  resolveMention = options.mention
  try {
    return {
      type: "doc",
      version: 1,
      content: blocks(text.replace(/\r\n/g, "\n")),
    }
  } finally {
    site = previous.site
    resolveMention = previous.resolveMention
  }
}

/**
 * The display names a Markdown text mentions as `@[Display Name]`, each once,
 * in order of appearance; `@[accountId]` is left out, as it needs no lookup.
 * Parsed exactly as `markdownToAdf` parses, so a name inside a code span or a
 * fence is never reported. A caller resolves these, then converts with a
 * `mention` lookup into the results.
 */
export const mentionNames = (text: string): string[] => {
  const names = new Set<string>()
  markdownToAdf(text, {
    mention: (name) => {
      names.add(name)
      return undefined
    },
  })
  return [...names]
}
