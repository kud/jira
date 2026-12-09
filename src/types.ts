export type JiraUser = {
  accountId: string
  displayName: string
  emailAddress?: string
  active?: boolean
}

export type JiraStatus = {
  id?: string
  name: string
  statusCategory?: { key: string; name: string }
}

export type JiraIssueParent = {
  id: string
  key: string
  fields?: {
    summary?: string
    status?: JiraStatus
    issuetype?: JiraIssueType
  }
}

export type JiraLinkedIssue = {
  key: string
  fields: {
    summary: string
    status: JiraStatus
  }
}

export type JiraIssueLink = {
  id: string
  type: JiraIssueLinkType
  inwardIssue?: JiraLinkedIssue
  outwardIssue?: JiraLinkedIssue
}

export type JiraSubtask = {
  key: string
  fields: {
    summary: string
    status: JiraStatus
  }
}

export type JiraIssueFields = {
  summary?: string
  status?: JiraStatus
  assignee?: JiraUser | null
  reporter?: JiraUser | null
  issuetype?: JiraIssueType
  priority?: { name: string } | null
  project?: { key: string; name: string }
  labels?: string[]
  parent?: JiraIssueParent
  created?: string
  updated?: string
  description?: unknown
  comment?: { comments: JiraComment[] }
  issuelinks?: JiraIssueLink[]
  subtasks?: JiraSubtask[]
  [field: string]: unknown
}

export type JiraIssue = {
  id: string
  key: string
  self: string
  fields: JiraIssueFields
}

export type JiraComment = {
  id: string
  author?: JiraUser
  created?: string
  body?: unknown
  /**
   * The comment this one replies to, when Jira returns it. Undocumented: the
   * v3 `Comment` schema has no such field, so it may be absent even on a reply.
   */
  parentId?: number | string
}

export type JiraTransition = {
  id: string
  name: string
  to?: JiraStatus
}

export type JiraBoard = { id: number; name: string; type?: string }

export type JiraSprint = {
  id: number
  name: string
  state: string
  startDate?: string
  endDate?: string
}

export type JiraProject = { id: string; key: string; name: string }

export type JiraField = {
  id: string
  name: string
  custom: boolean
  schema?: { type?: string; custom?: string }
}

/**
 * A page of the enhanced JQL search. `total` and `startAt` are deliberately
 * absent: /rest/api/3/search/jql replaced offset paging with an opaque cursor
 * and stopped reporting a count at all.
 */
export type JiraSearchPage = {
  issues: JiraIssue[]
  nextPageToken?: string
  isLast?: boolean
}

export type SearchOptions = {
  fields?: string[]
  maxResults?: number
  nextPageToken?: string
  expand?: string
}

export type JiraCreated = { id: string; key: string; self: string }

export type JiraNamed = { id: string; name: string; description?: string }

/**
 * `hierarchyLevel` is Jira Cloud's own word for what an issue type is in the
 * tree — 1 for Epic, 0 for a standard type, -1 for a sub-task — and it is how
 * a container is recognised here, so a renamed Epic or a level-1 Initiative
 * still heads its children. Server/DC may omit it, hence the name fallback.
 */
export type JiraIssueType = JiraNamed & {
  subtask?: boolean
  scope?: unknown
  hierarchyLevel?: number
}

export const isContainerType = (type: JiraIssueType | undefined): boolean =>
  !type
    ? false
    : type.hierarchyLevel !== undefined
      ? type.hierarchyLevel > 0
      : type.name.toLowerCase() === "epic"

export type JiraBoardColumn = { name: string; statuses: { id: string }[] }

export type JiraBoardConfiguration = {
  id: number
  name: string
  type?: string
  columnConfig?: { columns: JiraBoardColumn[] }
}

export type JiraVersion = JiraNamed & {
  released?: boolean
  archived?: boolean
  releaseDate?: string
}

export type JiraComponent = JiraNamed & { lead?: JiraUser }

export type JiraProjectStatuses = {
  id: string
  name: string
  statuses: JiraNamed[]
}

export type JiraEpic = {
  id: number
  key: string
  name: string
  summary?: string
  done?: boolean
}

export type JiraFilter = {
  id: string
  name: string
  jql?: string
  owner?: JiraUser
}

export type JiraRemoteLink = {
  id: number
  self?: string
  globalId?: string
  application?: { type?: string; name?: string }
  relationship?: string
  object: {
    url: string
    title: string
    summary?: string
    icon?: { url16x16?: string; title?: string }
  }
}

export type JiraWorklog = {
  id: string
  author?: JiraUser
  timeSpent?: string
  timeSpentSeconds?: number
  started?: string
  comment?: unknown
}

export type JiraIssueLinkType = {
  id: string
  name: string
  inward: string
  outward: string
}

export type JiraChangelogEntry = {
  id: string
  author?: JiraUser
  created?: string
  items?: {
    field: string
    fromString?: string | null
    toString?: string | null
  }[]
}
