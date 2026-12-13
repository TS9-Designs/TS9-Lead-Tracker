import { describe, expect, it } from 'vitest'
import { mentionsIn, splitMentions, typingMention } from '../../src/lib/mentions'

const people = [
  { email: 'n@x.com', name: 'Nadif' },
  { email: 'm@x.com', name: 'Martin' },
  { email: 'a@x.com', name: 'Ann Marie' },
  { email: 'b@x.com', name: 'Ann' },
]

describe('mentions', () => {
  it('finds each person mentioned once, whatever the case', () => {
    expect(mentionsIn('@nadif can you call? @Nadif please', people)).toEqual(['n@x.com'])
    expect(mentionsIn('@Martin and @Nadif', people)).toEqual(['m@x.com', 'n@x.com'])
  })
  it('prefers the longer name and ignores emails and partial words', () => {
    expect(mentionsIn('@Ann Marie, see this', people)).toEqual(['a@x.com'])
    expect(mentionsIn('@Ann, see this', people)).toEqual(['b@x.com'])
    expect(mentionsIn('mail bob@Nadif.com or @Nadifa', people)).toEqual([])
  })
  it('splits text so mentions can be highlighted', () => {
    expect(splitMentions('Hi @Nadif, call back', people)).toEqual([
      { text: 'Hi ', mention: false },
      { text: '@Nadif', mention: true },
      { text: ', call back', mention: false },
    ])
    expect(splitMentions('nothing here', [])).toEqual([{ text: 'nothing here', mention: false }])
  })
  it('knows when an @name is being typed', () => {
    expect(typingMention('ask @Na', 7)).toEqual({ start: 4, query: 'Na' })
    expect(typingMention('@', 1)).toEqual({ start: 0, query: '' })
    expect(typingMention('a@b', 3)).toBeNull()
    expect(typingMention('@Nadif ', 7)).toBeNull()
  })
})
