'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { flight, canSight, reunion, poll } = require('./local.cjs')

for (const event of ['back', 'pickedUp', 'recovered']) test(event, () => {
  const run = flight(undefined, 'flee', 1)
  assert.equal(canSight(flight(run, 'victory', 2), 2, 3), false)
  const clear = flight(run, event, 5)
  for (const at of [2, 5, 7]) assert.equal(canSight(clear, at, 6), false)
  assert.equal(canSight(clear, 6, 6), true)
  assert.equal(canSight(flight(clear, 'flee', 7), 8, 8), false)
})
test('local refusal and acceptance', () => {
  const local = { alone:true, cutOff:true, knowsRally:true }
  assert.equal(reunion(local), 'seek-contact-when-safe')
  assert.equal(reunion({...local, accepts:true}), 'return-to-unit')
  assert.equal(reunion({...local, alone:false}), null)
})
test('partial poll, no private data or duplicate credit', () => {
  const meta = { squad:'a', epoch:1, at:2, size:4, losses:0, transfers:0, pressure:'none', unable:false }
  const r = { ...meta, id:'private', x:4, stress:.6, broke:true, isolated:true, supported:false }
  assert.deepEqual(poll(meta, [r,{...r,epoch:0}]), {...meta,n:1,unknown:3,breaks:1,
    isolated:1,supported:false,band:'high'})
  assert.equal(poll(meta,[r,r]), null)
  assert.equal(poll(meta,[]), null)
})
