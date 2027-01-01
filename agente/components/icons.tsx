import type { StepIcon } from '@/lib/types'

const P: Record<string, React.ReactNode> = {
  chat: <path d="M12 4c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-.9 0-1.8-.1-2.6-.3L5 20l.9-3.400C4.4 15.2 3.5 13.2 3.5 11c0-3.9 3.8-7 8.5-7Z" />,
  screen: <><rect x="3.5" y="4" width="17" height="12.5" rx="3" /><path d="M8.5 20h7" /></>,
  clock: <><circle cx="12" cy="12" r="8.3" /><path d="M12 7.500V12l3 2" /></>,
  apps: <><rect x="4" y="4" width="6.7" height="6.7" rx="2" /><rect x="13.3" y="4" width="6.7" height="6.7" rx="2" /><rect x="4" y="13.3" width="6.7" height="6.7" rx="2" /><circle cx="16.650" cy="16.650" r="3.350" /></>,
  you: <><circle cx="12" cy="8.5" r="3.7" /><path d="M4.8 19.500c1-3.3 3.8-5 7.2-5s6.2 1.7 7.2 5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  up: <path d="M12 19V5.500M6 11l6-6 6 6" />,
  stop: <rect x="7" y="7" width="10" height="10" rx="2.5" fill="currentColor" stroke="none" />,
  mic: <><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.500a6.5 6.5 0 0 0 13 0M12 18v2.5" /></>,
  back: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  down: <path d="m6 9.5 6 6 6-6" />,
  check: <path d="m5 12.5 4.5 4.500L19 7.5" />,
  close: <path d="m6.5 6.5 11 11M17.5 6.500l-11 11" />,
  hand: <path d="M8.5 12V6.300a1.5 1.5 0 0 1 3 0V11m0-5.700V4.500a1.5 1.5 0 0 1 3 0V11m0-4.500a1.5 1.5 0 0 1 3 0V14c0 4-2.3 6.5-6 6.5-2.7 0-4.2-1.2-5.5-3.400L4 13.300c-.7-1.3.9-2.6 2-1.600l2.5 2.3" />,
  keyboard: <><rect x="3" y="6" width="18" height="12" rx="3" /><path d="M7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M8.5 14h7" /></>,
  full: <path d="M9 4H6a2 2 0 0 0-2 2v3M15 4h3a2 2 0 0 1 2 2v3M9 20H6a2 2 0 0 1-2-2v-3M15 20h3a2 2 0 0 0 2-2v-3" />,
  eye: <><path d="M2.8 12S6 5.8 12 5.8 21.2 12 21.2 12 18 18.2 12 18.2 2.8 12 2.8 12Z" /><circle cx="12" cy="12" r="2.8" /></>,
  click: <path d="m6 4.5 12.5 6.8-5.4 1.8-2 5.400L6 4.500Z" />,
  type: <path d="M5 7V5h14v2M12 5v14M9.5 19h5" />,
  globe: <><circle cx="12" cy="12" r="8.3" /><path d="M3.7 12h16.600M12 3.700c2.3 2.4 3.4 5.2 3.4 8.300s-1.1 5.9-3.4 8.300c-2.3-2.4-3.4-5.2-3.4-8.300S9.7 6.1 12 3.700Z" /></>,
  read: <path d="M5 6h14M5 10.500h14M5 15h9" />,
  terminal: <path d="m5 7 5 5-5 5M12.5 17H19" />,
  search: <><circle cx="11" cy="11" r="6.3" /><path d="m16 16 4 4" /></>,
  app: <><rect x="4" y="4" width="16" height="16" rx="5" /><path d="m9 12 2 2 4-4" /></>,
  memory: <path d="M7 4h10a1.5 1.5 0 0 1 1.5 1.500V20L12 16l-6.5 4V5.500A1.5 1.5 0 0 1 7 4Z" />,
  file: <><path d="M13.5 3.500H8a2.5 2.5 0 0 0-2.5 2.500v12A2.5 2.5 0 0 0 8 20.500h8a2.5 2.5 0 0 0 2.5-2.500V8.500l-5-5Z" /><path d="M13.5 3.500v5h5" /></>,
  plan: <path d="M10 6.500h9M10 12h9M10 17.500h9M4.5 6.500h1M4.5 12h1M4.5 17.500h1" />,
  note: <path d="M5 12h14" />,
  trash: <path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7" />,
}
export function Icon({ n, s = 22 }: { n: keyof typeof P | StepIcon; s?: number }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{P[n]}</svg>
}
