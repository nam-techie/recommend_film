import { isPairingUsable } from './watch-party-core.js'

// A wrong account/room must not burn somebody else's valid code.
export function consumeMemoryPairing(pairings, code, roomId, uid, now = Date.now()) {
  const record = pairings.get(code)
  if (!isPairingUsable(record, roomId, now) || record.uid !== uid) return null
  pairings.delete(code)
  return record
}
export const CONSUME_PAIRING_LUA = `
  local raw = redis.call('GET', KEYS[1])
  if not raw then return nil end
  local item = cjson.decode(raw)
  if item.roomId ~= ARGV[1] or item.uid ~= ARGV[2] or item.expiresAt <= tonumber(ARGV[3]) then return nil end
  redis.call('DEL', KEYS[1]); return raw
`
