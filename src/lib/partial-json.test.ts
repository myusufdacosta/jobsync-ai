import { describe, it, expect } from 'vitest'
import { parsePartialJson } from './partial-json'

describe('parsePartialJson', () => {
  it.each([
    ['', undefined],
    ['{', {}],
    ['{"a', {}],
    ['{"a"', {}],
    ['{"a":', {}],
    ['{"a":"Front', { a: 'Front' }],
    ['{"a":"x","b', { a: 'x' }],
    ['{"a":"x",', { a: 'x' }],
    ['{"n":7', { n: 7 }],
    ['{"n":72,"t":tr', { n: 72 }],
    ['{"t":true', { t: true }],
    ['{"n":-', {}],
    ['{"list":["a","b', { list: ['a', 'b'] }],
    ['{"list":["a",', { list: ['a'] }],
    ['{"o":[{"k":"v","w":"pa', { o: [{ k: 'v', w: 'pa' }] }],
    ['{"o":[{"k":"v"},{', { o: [{ k: 'v' }, {}] }],
    ['{"s":"line\\', { s: 'line' }],
    ['{"s":"a\\nb', { s: 'a\nb' }],
    ['{"s":"q\\"uote', { s: 'q"uote' }],
    ['{"s":"x\\u00', { s: 'x' }],
    ['{"s":"x\\u00e9', { s: 'xé' }],
    ['{"a":{"b":{"c":"deep', { a: { b: { c: 'deep' } } }],
    ['{"a":1}', { a: 1 }],
  ])('%j → %j', (input, expected) => {
    expect(parsePartialJson(input)).toEqual(expected)
  })

  it('handles every prefix of a real document without throwing', () => {
    const doc = JSON.stringify({
      job_title: 'Dev "Lead"',
      ats_score: 81,
      ok: false,
      none: null,
      items: [{ k: 'a\\b', n: 1.5e2 }, { k: 'é ü' }],
      text: 'para one\n\npara two',
    })
    for (let n = 0; n <= doc.length; n++) {
      expect(() => parsePartialJson(doc.slice(0, n))).not.toThrow()
    }
    expect(parsePartialJson(doc)).toEqual(JSON.parse(doc))
  })
})
