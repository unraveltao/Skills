export type Gate = 'requirements' | 'design' | 'delivery'
export type Stage = 0 | 1 | 2 | 3
export type Profile = 'ui-design' | 'legacy-ui' | 'blank'
export type Scope = 'full' | 'project' | 'search'
export type Level = 'required' | 'advisory' | 'omit'
export type Condition = 'always' | 'async' | 'search' | 'motion'
export type Edge = [string, string]
export type Point = { x: number, y: number }

export interface Step {
  id: string
  name: string
  sub: string
  icon: string
  detail: string
  out: string
  board: number
  stage: Stage
}

export interface Check {
  id: string
  title: string
  target: string
  source: string
  version: string
  body: string
  level: Level
  condition: Condition
  after: string[]
}

export interface Annotation {
  id: string
  target: string
  text: string
  locked: boolean
}

export interface Group {
  id: string
  name: string
  members: string[]
  kind: 'group' | 'subflow'
}

export interface Resource {
  id: string
  target: string
  locator: string
  version: string
  license: string
  locked: boolean
}

export interface Dependency {
  id: string
  target: string
  source: string
  version: string
  license: string
  permissions: string
  alternative: string
  state: 'proposed' | 'declined'
}

export interface Workflow {
  schema: 'unravel-workflow/1'
  policyVersion: 'owner-review/1'
  id: string
  title: string
  profile: Profile
  revision: number
  graph: { nodes: Step[], edges: Edge[] }
  subflows: Array<{ board: number, owner: string, name: string }>
  groups: Group[]
  layout: Record<string, Point>
  annotations: Annotation[]
  resources: Resource[]
  dependencies: Dependency[]
  modules: Check[]
  rules: Check[]
  conditions: { scope: Scope }
  budget: {rounds:number, stale:number, repeat:number, pivots:number, time:number, tokens:number}
  approvalPolicy: Array<{ id: Gate, owner: true, status: 'pending' }>
}

export interface Migration {
  from: string
  mapping: Record<string, Gate>
  added: Gate[]
  changes: string[]
  approvalsTransferred: false
  evidenceTransferred: false
}

export interface Imported {
  workflow: Workflow
  original: string
  report: Migration | null
}
