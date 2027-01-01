export type Profile = {
  name: string
  userName: string
  timezone: string
  /** Cuánto escribe por su cuenta. */
  proactivity: 'mucho' | 'normal' | 'poco'
  /** `siempre`: pide permiso para cualquier cambio en tus apps. `importante`: solo si sale algo hacia otras personas, se paga o se borra. */
  approvals: 'siempre' | 'importante'
  effort: 'low' | 'medium' | 'high'
  style: string
  createdAt: number
}

export type Step = { id: string; icon: StepIcon; label: string; state: 'run' | 'ok' | 'error' }
export type StepIcon = 'eye' | 'click' | 'type' | 'globe' | 'read' | 'terminal' | 'search' | 'app' | 'memory' | 'clock' | 'file' | 'plan' | 'note'

type Base = { id: string; at: number; rev: number }
export type Item = Base &
  (
    | { kind: 'user'; text: string; files?: string[] }
    | { kind: 'agent'; text: string; live?: boolean }
    | { kind: 'work'; steps: Step[]; live?: boolean; shot?: string; ms?: number }
    | { kind: 'plan'; steps: { text: string; state: 'todo' | 'run' | 'ok' }[] }
    | { kind: 'approval'; title: string; detail: string; state: 'open' | 'yes' | 'no' | 'reply' }
    | { kind: 'takeover'; reason: string; state: 'open' | 'done' }
    | { kind: 'connect'; app: string; name: string; url: string; logo?: string }
    | { kind: 'file'; name: string; size: number; file: string }
    | { kind: 'notice'; text: string }
  )
export type NewItem = Item extends infer I ? (I extends Item ? Omit<I, 'id' | 'at' | 'rev'> & { id?: string } : never) : never

export type RunStatus = 'idle' | 'running' | 'waiting'
export type Run = { status: RunStatus; wait?: 'approval' | 'takeover'; doing?: string; startedAt?: number }

export type Memory = { id: string; text: string; at: number }

export type Schedule =
  | { kind: 'once'; at: string }
  | { kind: 'daily'; time: string }
  | { kind: 'weekly'; time: string; days: number[] }
  | { kind: 'every'; hours: number }
export type Task = { id: string; title: string; prompt: string; schedule: Schedule; next: number; enabled: boolean; last?: number }

export type State = {
  rev: number
  items: Item[]
  run: Run
  profile: Profile | null
  control: 'agent' | 'user'
  computer: 'off' | 'booting' | 'on'
}

/** Lo que viaja por el flujo mientras el agente trabaja. */
export type Event =
  | { t: 'item'; item: Item }
  | { t: 'delta'; id: string; text: string }
  | { t: 'run'; run: Run }
  | { t: 'error'; message: string }

export type App = { slug: string; name: string; logo?: string; description?: string; connected: boolean }
