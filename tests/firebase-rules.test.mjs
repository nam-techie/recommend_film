import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'

const projectId = 'demo-moviewiser-rules-test'
const databaseNamespace = `${projectId}-default-rtdb`
const databaseBase = `http://127.0.0.1:9000/.json?ns=${databaseNamespace}`
const authBase = `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-key`
const users = {}

async function createUser(name) {
  const response = await fetch(authBase, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) })
  assert.equal(response.status, 200)
  const value = await response.json()
  users[name] = { uid: value.localId, token: value.idToken }
}
const url = (path, token) => `http://127.0.0.1:9000/${path}.json?ns=${databaseNamespace}${token ? `&auth=${encodeURIComponent(token)}` : ''}`
const write = (path, value, actor) => fetch(url(path, users[actor]?.token), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) })
const patch = (path, value, actor) => fetch(url(path, users[actor]?.token), { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) })
const read = (path, actor) => fetch(url(path, users[actor]?.token))

before(async () => {
  await Promise.all(['alice', 'bob', 'mallory'].map(createUser))
  const now = Date.now()
  const profiles = Object.fromEntries(Object.entries(users).map(([name, user]) => [user.uid, { uid: user.uid, username: name, displayName: name[0].toUpperCase() + name.slice(1), createdAt: now, updatedAt: now, isPublic: true, showRecentMovies: true, showWatchlist: true, showActivity: true, allowWatchPartyInvites: true }]))
  const response = await fetch(databaseBase, { method: 'PUT', headers: { 'content-type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ publicProfiles: profiles }) })
  assert.ok([200, 401].includes(response.status))
  // Emulator owner token is accepted through the REST auth override only when rules are disabled;
  // seed through each profile owner's allowed path instead.
  if (response.status !== 200) await Promise.all(Object.entries(profiles).map(([uid, profile]) => write(`publicProfiles/${uid}`, profile, Object.keys(users).find((name) => users[name].uid === uid))))
})

after(async () => { await fetch(databaseBase, { method: 'DELETE' }).catch(() => undefined) })

test('sender can request, cannot self-request, and blocked users are denied', async () => {
  const now = Date.now()
  const request = { uid: users.alice.uid, username: 'alice', displayName: 'Alice', createdAt: now }
  assert.equal((await patch('', { [`friendRequests/${users.bob.uid}/${users.alice.uid}`]: request, [`sentFriendRequests/${users.alice.uid}/${users.bob.uid}`]: { uid: users.bob.uid, username: 'bob', displayName: 'Bob', createdAt: now } }, 'alice')).status, 200)
  assert.equal((await write(`friendRequests/${users.alice.uid}/${users.alice.uid}`, request, 'alice')).status, 401)
  assert.equal((await write(`blocks/${users.bob.uid}/${users.mallory.uid}`, true, 'bob')).status, 200)
  assert.equal((await write(`friendRequests/${users.bob.uid}/${users.mallory.uid}`, { uid: users.mallory.uid, username: 'mallory', displayName: 'Mallory', createdAt: now }, 'mallory')).status, 401)
})

test('only recipient accepts and presence is readable only after friendship', async () => {
  const now = Date.now()
  const friendshipPatch = {
    [`friendships/${users.alice.uid}/${users.bob.uid}`]: { uid: users.bob.uid, username: 'bob', displayName: 'Bob', createdAt: now },
    [`friendships/${users.bob.uid}/${users.alice.uid}`]: { uid: users.alice.uid, username: 'alice', displayName: 'Alice', createdAt: now },
    [`friendRequests/${users.bob.uid}/${users.alice.uid}`]: null,
    [`sentFriendRequests/${users.alice.uid}/${users.bob.uid}`]: null,
  }
  assert.equal((await patch('', friendshipPatch, 'alice')).status, 401)
  assert.equal((await patch('', friendshipPatch, 'bob')).status, 200)
  assert.equal((await write(`presenceConnections/${users.alice.uid}/tab`, true, 'alice')).status, 200)
  assert.equal((await read(`presenceConnections/${users.alice.uid}`, 'bob')).status, 200)
  assert.equal((await read(`presenceConnections/${users.alice.uid}`, 'mallory')).status, 401)
  assert.equal((await patch('', { [`friendships/${users.alice.uid}/${users.bob.uid}`]: null, [`friendships/${users.bob.uid}/${users.alice.uid}`]: null }, 'alice')).status, 200)
  assert.equal((await read(`presenceConnections/${users.alice.uid}`, 'bob')).status, 401)
})

test('monetization data stays server-only for authenticated clients', async () => {
  assert.equal((await read('monetization/plans', 'alice')).status, 401)
  assert.equal((await write('monetization/affiliatePolicy', { enabled: true }, 'alice')).status, 401)
  assert.equal((await write(`monetization/entitlements/${users.alice.uid}`, { plan: 'ultra' }, 'alice')).status, 401)
})

test('entitlement, Star and feedback data stay server-only', async () => {
  const uid = users.alice.uid
  assert.equal((await read(`entitlementGrantStates/${uid}`, 'alice')).status, 401)
  assert.equal((await write(`entitlementGrants/${uid}/fake`, { plan: 'ultra' }, 'alice')).status, 401)
  assert.equal((await write('githubStar/claims/fake', { uid }, 'alice')).status, 401)
  assert.equal((await read('githubStar/states/1', 'alice')).status, 401)
  assert.equal((await write('support/feedback/fake', { uid, message: 'spoofed' }, 'alice')).status, 401)
  assert.equal((await read('support/feedback/fake', 'alice')).status, 401)
})
test('private profile projections are blocked at the data layer', async () => {
  const uid = users.alice.uid
  assert.equal((await patch(`publicProfiles/${uid}`, { isPublic: false }, 'alice')).status, 200)
  assert.equal((await read(`publicProfiles/${uid}`, 'bob')).status, 401)
  assert.equal((await read(`publicProfiles/${uid}`, 'alice')).status, 200)
  assert.equal((await write(`publicWatchlists/${uid}/movie`, { slug: 'movie' }, 'alice')).status, 200)
  assert.equal((await read(`publicWatchlists/${uid}`, 'bob')).status, 401)
  assert.equal((await patch(`publicProfiles/${uid}`, { isPublic: true }, 'alice')).status, 200)
})

test('analytics, content and community mutations are server-only', async () => {
  const review = { id: users.alice.uid, movieSlug: 'sample', movieTitle: 'Sample', authorUid: users.alice.uid, authorName: 'Alice', authorUsername: 'alice', rating: 8, content: 'Review', createdAt: Date.now(), updatedAt: Date.now() }
  assert.equal((await write(`reviews/sample/${users.alice.uid}`, review, 'alice')).status, 401)
  assert.equal((await write(`following/${users.alice.uid}/${users.bob.uid}`, true, 'alice')).status, 401)
  assert.equal((await write(`analytics/playbackSessions/fake`, { uid: users.alice.uid }, 'alice')).status, 401)
  assert.equal((await write(`content/featuredVersions/fake`, { status: 'published' }, 'alice')).status, 401)
})

test('clients cannot forge system notifications and recipients can only mark existing notifications read', async () => {
  const now = Date.now()
  const forged = { id: 'forged', eventId: 'payment:x', actorUid: 'system', actorName: 'CineMind', type: 'plan_activated', title: 'Fake', body: 'Fake', severity: 'success', read: false, createdAt: now }
  assert.equal((await write(`notifications/${users.alice.uid}/forged`, forged, 'alice')).status, 401)

  const social = { id: 'social', actorUid: users.alice.uid, actorName: 'Alice', actorUsername: 'alice', type: 'follow', read: false, createdAt: now }
  assert.equal((await write(`notifications/${users.bob.uid}/social`, social, 'alice')).status, 200)
  assert.equal((await patch(`notifications/${users.bob.uid}/social`, { read: true }, 'bob')).status, 200)
  assert.equal((await patch(`notifications/${users.bob.uid}/social`, { actorName: 'Tampered' }, 'bob')).status, 401)
})

test('friends chat privately, and only with current friends who have not blocked each other', async () => {
  const [a, b] = [users.alice.uid, users.bob.uid].sort()
  const now = { '.sv': 'timestamp' }
  const message = (from, more = {}) => ({ from: users[from].uid, text: 'Xem phim không?', at: now, ...more })
  const path = `directMessages/${a}/${b}`
  assert.equal((await write(`${path}/early`, message('alice'), 'alice')).status, 401)
  const friend = (name) => ({ uid: users[name].uid, username: name, displayName: name[0].toUpperCase() + name.slice(1), createdAt: Date.now() })
  assert.equal((await write(`friendRequests/${users.bob.uid}/${users.alice.uid}`, friend('alice'), 'alice')).status, 200)
  assert.equal((await patch('', { [`friendships/${users.alice.uid}/${users.bob.uid}`]: friend('bob'), [`friendships/${users.bob.uid}/${users.alice.uid}`]: friend('alice') }, 'bob')).status, 200)

  const inbox = { from: users.alice.uid, text: 'Xem phim không?', at: now }
  assert.equal((await patch('', { [`${path}/m1`]: message('alice'), [`directInbox/${users.alice.uid}/${users.bob.uid}`]: inbox, [`directInbox/${users.bob.uid}/${users.alice.uid}`]: inbox }, 'alice')).status, 200)
  assert.equal((await read(path, 'bob')).status, 200)
  assert.equal((await read(path, 'mallory')).status, 401)
  assert.equal((await read(`directInbox/${users.bob.uid}`, 'alice')).status, 401)
  assert.equal((await write(`${path}/forged`, message('bob'), 'alice')).status, 401)
  assert.equal((await write(`${path}/m1`, message('alice', { text: 'sửa' }), 'alice')).status, 401)
  assert.equal((await write(`${path}/old`, message('alice', { at: 1 }), 'alice')).status, 401)
  assert.equal((await write(`${path}/long`, message('alice', { text: 'x'.repeat(501) }), 'alice')).status, 401)
  assert.equal((await write(`${path}/card`, message('alice', { roomId: 'ABC123' }), 'alice')).status, 401)
  assert.equal((await write(`directMessages/${b}/${a}/swapped`, message('alice'), 'alice')).status, 401)
  assert.equal((await write(`blocks/${users.bob.uid}/${users.alice.uid}`, true, 'bob')).status, 200)
  assert.equal((await write(`${path}/blocked`, message('alice'), 'alice')).status, 401)
})

test('follow lists, activity and the username directory cannot be dumped', async () => {
  for (const path of ['following', 'followers', 'usernames', `following/${users.alice.uid}`, `activities/${users.alice.uid}`]) assert.equal((await read(path, 'bob')).status, 401, path)
  assert.equal((await read(`following/${users.alice.uid}`, 'alice')).status, 200)
  assert.equal((await read('usernames/alice', 'bob')).status, 200)
})

test('strangers cannot write directly, open their own conversation or fake a request', async () => {
  const [a, b] = [users.alice.uid, users.mallory.uid].sort()
  const message = { from: users.mallory.uid, text: 'chào', at: { '.sv': 'timestamp' } }
  assert.equal((await write(`directMessages/${a}/${b}/x`, message, 'mallory')).status, 401)
  assert.equal((await write(`directInbox/${users.alice.uid}/${users.mallory.uid}`, message, 'mallory')).status, 401)
  assert.equal((await write(`directPeers/${users.mallory.uid}/${users.alice.uid}`, { open: true }, 'mallory')).status, 401)
  assert.equal((await write(`directRequests/${users.alice.uid}/${users.mallory.uid}`, { count: 0 }, 'mallory')).status, 401)
  assert.equal((await read(`directRequests/${users.alice.uid}`, 'mallory')).status, 401)
  assert.equal((await read(`directRequests/${users.alice.uid}`, 'alice')).status, 200)
})
