import test from 'node:test'
import assert from 'node:assert/strict'
import { consumeMemoryPairing } from '../remote-pairing.js'

test('same-account pairing consumes exactly once, preserving screen binding',()=>{
  const record={roomId:'ABCDEF',memberId:'m',uid:'u',screenId:'screen',expiresAt:200}
  const codes=new Map([['PAIR01',record]])
  assert.equal(consumeMemoryPairing(codes,'PAIR01','ABCDEF','u',199),record)
  assert.equal(consumeMemoryPairing(codes,'PAIR01','ABCDEF','u',199),null)
})
test('wrong account/room/code and expired pairing fail without consuming a valid code',()=>{
  const record={roomId:'ABCDEF',memberId:'m',uid:'u',screenId:'screen',expiresAt:200}
  const codes=new Map([['PAIR01',record]])
  for (const args of [['PAIR01','ABCDEF','other',100],['PAIR01','OTHER1','u',100],['MISSING','ABCDEF','u',100]]) assert.equal(consumeMemoryPairing(codes,...args),null)
  assert.equal(codes.get('PAIR01'),record)
  assert.equal(consumeMemoryPairing(codes,'PAIR01','ABCDEF','u',200),null)
})
