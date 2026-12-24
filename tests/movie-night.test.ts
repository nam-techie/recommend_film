import { describe, expect, it } from 'vitest'
import { leadingNightSlugs, nightScores, projectNight, validNightId, validNightUid, type MovieNight } from '@/lib/movie-night'
function night(): MovieNight {
  return { id: '11111111-1111-4111-8111-111111111111', ownerUid: 'host', ownerName: 'Host', name: 'Friends', kind: 'night',
    phase: 'voting', revision: 2, round: 1, createdAt: 1, updatedAt: 1,
    members: { host: { name: 'Host', joinedAt: 1 }, friend: { name: 'Friend', joinedAt: 1 } },
    invited: { guest: { name: 'Guest', expiresAt: Date.now() + 60000 } },
    candidates: { a: { slug: 'a', title: 'A', year: null }, b: { slug: 'b', title: 'B', year: null } },
    votes: { host: { a: true, b: true }, friend: { a: false, b: true }, removed: { a: true } }, winner: null }
}
describe('Movie Night aggregate and privacy boundary', () => {
  it('counts only current members and ranks more approvals before fewer rejections', () => {
    expect(nightScores(night())).toEqual([{ slug: 'b', yes: 2, no: 0, answered: 2 }, { slug: 'a', yes: 1, no: 1, answered: 2 }])
    expect(leadingNightSlugs(night())).toEqual(['b'])
    const tie = night(); tie.votes = { host: { a: true, b: true } }
    expect(leadingNightSlugs(tie)).toEqual(['a', 'b'])
    tie.votes = { host: { a: false } }; expect(leadingNightSlugs(tie)).toEqual([])
  })
  it('never projects another member vote map and hides board content before acceptance', () => {
    const member = projectNight(night(), 'friend', false, 8)
    expect(member.ownVotes).toEqual({ a: false, b: true })
    expect(member).not.toHaveProperty('votes')
    expect(member.invited).toEqual([])
    const invited = projectNight(night(), 'guest', false, 8)
    expect(invited).toMatchObject({ status: 'invited', candidates: [], scores: [], members: [], ownVotes: {}, totalVoters: 0, winner: null })
  })
  it('retains read access when locked and hides expired invites from host DTO', () => {
    const board = night(); board.invited.expired = { name: 'Expired', expiresAt: 1 }
    const dto = projectNight(board, 'host', true, 0)
    expect(dto.locked).toBe(true); expect(dto.candidates).toHaveLength(2)
    expect(dto.invited.map(member => member.uid)).toEqual(['guest'])
  })
  it('rejects path/prototype keys and malformed group ids', () => {
    for (const uid of ['../other', '__proto__', 'constructor', 'prototype', '']) expect(validNightUid(uid)).toBe(false)
    expect(validNightUid('host-123')).toBe(true)
    expect(validNightId(night().id)).toBe(true)
    expect(validNightId('../other')).toBe(false)
  })
})
