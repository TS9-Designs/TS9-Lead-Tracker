export interface Person { email: string; name: string }

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Matches @Name for anyone in `people`, longest names first so "@Ann Marie" wins over "@Ann". */
function pattern(people: Person[]): RegExp | null {
  const names = [...new Set(people.map((p) => p.name.trim()).filter(Boolean))].sort((a, b) => b.length - a.length)
  return names.length ? new RegExp(`(^|[^\\w@])@(${names.map(escape).join('|')})(?![\\w])`, 'gi') : null
}

/** Emails of the people mentioned in `text`, each once. */
export function mentionsIn(text: string, people: Person[]): string[] {
  const re = pattern(people)
  if (!re) return []
  const found = new Set<string>()
  for (const m of text.matchAll(re)) {
    const p = people.find((x) => x.name.trim().toLowerCase() === m[2].toLowerCase())
    if (p) found.add(p.email)
  }
  return [...found]
}

/** `text` cut into plain pieces and @mentions, for showing the mentions highlighted. */
export function splitMentions(text: string, people: Person[]): { text: string; mention: boolean }[] {
  const re = pattern(people)
  if (!re) return [{ text, mention: false }]
  const parts: { text: string; mention: boolean }[] = []
  let at = 0
  for (const m of text.matchAll(re)) {
    const start = m.index + m[1].length
    if (start > at) parts.push({ text: text.slice(at, start), mention: false })
    parts.push({ text: `@${m[2]}`, mention: true })
    at = start + m[2].length + 1
  }
  if (at < text.length) parts.push({ text: text.slice(at), mention: false })
  return parts
}

/** The @word being typed just before the caret, if any: where its @ is and the letters after it. */
export function typingMention(text: string, caret: number): { start: number; query: string } | null {
  const m = /(^|\s)@([^\s@]*)$/.exec(text.slice(0, caret))
  return m ? { start: caret - m[2].length - 1, query: m[2] } : null
}
