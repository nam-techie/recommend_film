import test from 'node:test'
import assert from 'node:assert/strict'
import { directMessageUpdates, directoryProfile, isAnonymousFirebaseActor, requestIp } from './social-core.js'

test('anonymous Firebase accounts are rejected', () => {
  assert.equal(isAnonymousFirebaseActor({ firebase: { sign_in_provider: 'anonymous' } }), true)
  assert.equal(isAnonymousFirebaseActor({ firebase: { sign_in_provider: 'google.com' } }), false)
})

test('directory profile exposes only public lookup fields', () => {
  assert.deepEqual(directoryProfile({ uid: 'u1', username: 'nam', displayName: 'Nam', avatar: 'https://example.com/a.jpg', email: 'secret@example.com', settings: { private: true } }), {
    uid: 'u1', username: 'nam', displayName: 'Nam', avatar: 'https://example.com/a.jpg',
  })
  assert.equal(directoryProfile({ uid: 'u1', displayName: 'Nam' }), null)
})

test('request IP uses the value appended by the closest trusted proxy', () => {
  assert.equal(requestIp({ headers: { 'x-forwarded-for': 'spoofed, 203.0.113.9' }, socket: { remoteAddress: '127.0.0.1' } }), '203.0.113.9')
  assert.equal(requestIp({ headers: {}, socket: { remoteAddress: '127.0.0.1' } }), '127.0.0.1')
})

test('an invite lands in the one conversation both friends share', () => {
  const message = { text: 'Mời bạn xem A', at: 5, movie: { slug: 'a', title: 'A', poster: null } }
  const there = directMessageUpdates('m1', 'uidB', 'uidA', message)
  assert.deepEqual(there['directMessages/uidA/uidB/m1'], { ...message, from: 'uidB' })
  assert.deepEqual(there['directInbox/uidA/uidB'], { from: 'uidB', text: 'Mời bạn xem A', at: 5 })
  assert.deepEqual(Object.keys(directMessageUpdates('m1', 'uidA', 'uidB', message))[0], 'directMessages/uidA/uidB/m1')
})
