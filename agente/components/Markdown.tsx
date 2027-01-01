import { Fragment, type ReactNode } from 'react'

const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g

function inline(s: string): ReactNode[] {
  const out: ReactNode[] = []
  let at = 0
  for (const m of s.matchAll(INLINE)) {
    if (m.index > at) out.push(s.slice(at, m.index))
    const k = m.index
    if (m[1]) out.push(<code key={k}>{m[1].slice(1, -1)}</code>)
    else if (m[2]) out.push(<strong key={k}>{inline(m[2].slice(2, -2))}</strong>)
    else if (m[3]) out.push(<em key={k}>{m[3].slice(1, -1)}</em>)
    else { const url = m[5] ?? m[6]; out.push(<a key={k} href={url} target="_blank" rel="noopener noreferrer">{m[4] ?? url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)}</a>) }
    at = k + m[0].length
  }
  if (at < s.length) out.push(s.slice(at))
  return out
}

/** Lo justo de Markdown para un chat. Construye elementos, nunca HTML, así que no puede colarse código. */
export function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = []
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; ) {
    const l = lines[i], k = i
    if (!l.trim()) { i++; continue }
    if (l.startsWith('```')) {
      const code: string[] = []
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) code.push(lines[i])
      i++
      out.push(<pre key={k}><code>{code.join('\n')}</code></pre>)
    } else if (/^\s*([-*•]|\d+[.)])\s+/.test(l)) {
      const ordered = /^\s*\d/.test(l), items: string[] = []
      for (; i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i]); i++) items.push(lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, ''))
      const li = items.map((x, n) => <li key={n}>{inline(x)}</li>)
      out.push(ordered ? <ol key={k}>{li}</ol> : <ul key={k}>{li}</ul>)
    } else if (l.startsWith('|') && /^\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? '')) {
      const cells = (r: string) => r.replace(/^\||\|\s*$/g, '').split('|').map((c) => c.trim())
      const head = cells(l), rows: string[][] = []
      for (i += 2; i < lines.length && lines[i].startsWith('|'); i++) rows.push(cells(lines[i]))
      out.push(<div key={k} className="table"><table><thead><tr>{head.map((c, n) => <th key={n}>{inline(c)}</th>)}</tr></thead><tbody>{rows.map((r, n) => <tr key={n}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>)}</tbody></table></div>)
    } else if (/^#{1,4}\s/.test(l)) {
      out.push(<h3 key={k}>{inline(l.replace(/^#+\s/, ''))}</h3>)
      i++
    } else {
      const p: string[] = []
      for (; i < lines.length && lines[i].trim() && !/^(```|#{1,4}\s|\||\s*([-*•]|\d+[.)])\s)/.test(lines[i]); i++) p.push(lines[i])
      if (!p.length) p.push(lines[i++])
      out.push(<p key={k}>{p.map((x, n) => <Fragment key={n}>{n > 0 && <br />}{inline(x)}</Fragment>)}</p>)
    }
  }
  return <>{out}</>
}
