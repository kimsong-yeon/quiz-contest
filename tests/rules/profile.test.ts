import { describe, expect, it } from 'vitest'
import { defaultDisplayName, parseProfileInput } from '../../lib/rules/profile'

describe('parseProfileInput', () => {
  it('역할과 이름이 맞으면 앞뒤 빈칸을 뗀 값을 돌려줌', () => {
    expect(parseProfileInput('setter', '  출제자1 ')).toEqual({ ok: true, role: 'setter', displayName: '출제자1' })
    expect(parseProfileInput('player', '응시자1')).toEqual({ ok: true, role: 'player', displayName: '응시자1' })
  })

  it('역할이 setter, player가 아니면 실패', () => {
    for (const role of [null, '', 'admin', 'SETTER', 'setter ']) {
      const r = parseProfileInput(role, '이름')
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.result.startsWith('실패')).toBe(true)
    }
  })

  it('이름이 없거나 빈칸뿐이면 실패', () => {
    for (const name of [null, '', '   ']) {
      const r = parseProfileInput('player', name)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.result.startsWith('실패')).toBe(true)
    }
  })

  it('이름은 글자 수로 1~20자(DB의 char_length와 같게 셈)', () => {
    expect(parseProfileInput('player', '가'.repeat(20)).ok).toBe(true)
    expect(parseProfileInput('player', '가'.repeat(21)).ok).toBe(false)
    // 이모지 하나는 JS의 length로는 2지만 DB의 char_length로는 1임
    expect(parseProfileInput('player', '😀'.repeat(20)).ok).toBe(true)
    expect(parseProfileInput('player', '😀'.repeat(21)).ok).toBe(false)
  })

  it('글자가 아닌 값(파일)은 실패', () => {
    const r = parseProfileInput('player', new Blob(['x']) as unknown as FormDataEntryValue)
    expect(r.ok).toBe(false)
  })
})

describe('defaultDisplayName', () => {
  it('깃허브 아이디(user_name)를 기본값으로 씀', () => {
    expect(defaultDisplayName({ user_name: 'octocat' })).toBe('octocat')
  })

  it('없으면 preferred_username, 그것도 없으면 빈칸', () => {
    expect(defaultDisplayName({ preferred_username: 'mona' })).toBe('mona')
    expect(defaultDisplayName({})).toBe('')
    expect(defaultDisplayName(undefined)).toBe('')
    expect(defaultDisplayName({ user_name: 123 })).toBe('')
  })

  it('20자를 넘으면 앞 20자만', () => {
    expect(defaultDisplayName({ user_name: 'a'.repeat(30) })).toBe('a'.repeat(20))
  })
})
