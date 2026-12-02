import { describe, expect, it } from 'vitest'
import { shortSha } from '../../lib/rules/build'

describe('shortSha', () => {
  it('커밋 번호의 앞 7자리를 돌려줌', () => {
    expect(shortSha('abcdef1234567890')).toBe('abcdef1')
  })

  it('값이 없으면 local', () => {
    expect(shortSha(undefined)).toBe('local')
    expect(shortSha('')).toBe('local')
  })
})
