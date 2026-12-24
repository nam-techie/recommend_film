import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { createKeyedLock } from '../room-lock.js'

test('concurrent read-modify-writes of one room keep every member', async () => {
  const withLock = createKeyedLock()
  let stored = { members: [] }
  const join = (name) => withLock('ABC123', async () => {
    const room = structuredClone(stored)
    await wait(5)
    room.members.push(name)
    stored = room
  })
  await Promise.all([join('a'), join('b'), join('c')])
  assert.deepEqual(stored.members, ['a', 'b', 'c'])
})

test('a failing task does not block the next one', async () => {
  const withLock = createKeyedLock()
  await assert.rejects(withLock('r', async () => { throw new Error('boom') }))
  assert.equal(await withLock('r', async () => 'ok'), 'ok')
})
