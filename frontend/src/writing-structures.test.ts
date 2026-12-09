import { describe, expect, it } from 'vitest'
import { applyStarter, compose, fromWorkspace, insertExample, recommendedLayout, structures } from './writing-structures'

describe('guided writing', () => {
  const starters = structures.opinion.sections[0].fields[0].starters

  it('replaces the selected starter while retaining what the learner typed', () => {
    const label = 'There is considerable debate over whether'
    expect(applyStarter('It is often argued that public transport should be free.', label, starters))
      .toBe(label + ' public transport should be free.')
  })

  it('completes a starter and keeps the user’s own position when adding a separate example', () => {
    const sentence = 'It is often argued that buses should be free.'
    expect(insertExample(starters[0] + ' ', sentence, starters)).toBe(sentence)
    const position = 'I support cheaper buses.'
    const example = 'Lower fares can help workers reach more jobs.'
    const combined = insertExample(position, example, starters)
    expect(combined).toBe(position + ' ' + example)
    expect(insertExample(combined, example, starters)).toBe(combined)
  })

  it('recommends a discussion structure and composes separated paragraphs', () => {
    const draft = fromWorkspace({ task: 'task2', question: 'Discuss both views and give your opinion.', chart: '' })
    expect(draft.layout).toBe('discussion')
    draft.slots = {
      intro_context: 'People disagree on whether buses should be free.',
      intro_position: 'I support lower fares.',
      body_a_point: 'Lower fares can expand access.',
      body_b_point: 'Services still need funding.',
      summary_position: 'On balance, cost should fall.',
    }
    expect(compose(draft)).toBe('People disagree on whether buses should be free. I support lower fares.\n\nLower fares can expand access.\n\nServices still need funding.\n\nOn balance, cost should fall.')
    expect(recommendedLayout('general1', draft.question)).toBe('letter')
  })
})
