import { describe, expect, it } from 'vitest'
import { buildTakenTopics, findTakenTopic, normalizeTopic } from '../utils/topicMatch'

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

describe('buildTakenTopics', () => {
  const rows = [
    {
      suggestion_form_id: 671,
      student_program: { student: { name: 'Ahmad', registration_number: '1001' } },
      topics: [
        { suggested_topic_id: 827, topic_name: 'فورم پیشنهاد دوم', confirmation_status: 'pending' },
        { suggested_topic_id: 828, topic_name: 'موضوع دوم میباشد', confirmation_status: 'pending' },
      ],
      committee_decision: { approved_topic_id: 827 },
    },
    {
      suggestion_form_id: 672,
      student_program: { student: { name: 'Sara', registration_number: '1002' } },
      topics: [
        { suggested_topic_id: 830, topic_name: 'Pending Idea', confirmation_status: 'pending' },
      ],
      committee_decision: null,
    },
  ]

  it('treats the committee-approved topic as taken, ignores pending ones', () => {
    const list = buildTakenTopics(rows)
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ topic: 'فورم پیشنهاد دوم', owner: 'Ahmad', reg: '1001', formId: 671 })
  })

  it('also accepts confirmation_status approved as fallback', () => {
    const list = buildTakenTopics([{
      suggestion_form_id: 5,
      student_program: { student: { name: 'X', registration_number: '9' } },
      topics: [{ suggested_topic_id: 1, topic_name: 'T', confirmation_status: 'approved' }],
      committee_decision: null,
    }])
    expect(list).toHaveLength(1)
  })
})
