import { describe, expect, it } from 'vitest'
import { findTakenTopic, normalizeTopic } from '../utils/topicMatch'

const TAKEN = [
  { topic: 'Deep Learning in Medicine', owner: 'Ahmad', reg: '1001', formId: 1 },
  { topic: 'Quantum Networks', owner: 'Sara', reg: '1002', formId: 2 },
]

describe('topicMatch', () => {
  it('normalizes whitespace and case', () => {
    expect(normalizeTopic('  Deep   LEARNING ')).toBe('deep learning')
    expect(normalizeTopic(null)).toBe('')
  })

  it('returns null for empty input', () => {
    expect(findTakenTopic('', TAKEN)).toBeNull()
    expect(findTakenTopic('   ', TAKEN)).toBeNull()
  })

  it('finds exact matches regardless of case/spacing', () => {
    const hit = findTakenTopic('deep learning IN medicine', TAKEN)
    expect(hit?.kind).toBe('exact')
    expect(hit?.entry.owner).toBe('Ahmad')
  })

  it('finds similar matches only for 6+ chars', () => {
    expect(findTakenTopic('quant', TAKEN)).toBeNull()
    const hit = findTakenTopic('quantum net', TAKEN)
    expect(hit?.kind).toBe('similar')
    expect(hit?.entry.owner).toBe('Sara')
  })

  it('excludes the form being edited', () => {
    expect(findTakenTopic('Quantum Networks', TAKEN, 2)).toBeNull()
    expect(findTakenTopic('Quantum Networks', TAKEN, 1)?.kind).toBe('exact')
  })

  it('returns null when nothing matches', () => {
    expect(findTakenTopic('Totally New Topic Idea Here', TAKEN)).toBeNull()
  })
})
