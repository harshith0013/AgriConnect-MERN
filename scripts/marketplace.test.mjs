import { loadTemporaryApp } from './temporary-app.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'

test('a farmer can reject an offer, relist and confirm exactly one order', async t => {
  const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
  t.after(() => db.stop())
  const { app, prisma } = await loadTemporaryApp(db.getUri('market_test'))
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    server.close()
    await prisma.$disconnect()
  })

  async function request(path, status, token, data, method = data ? 'POST' : 'GET') {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(data)
    })
    const body = await response.json()
    assert.equal(response.status, status, path + ' ' + body.error)
    return body
  }

  const user = { name: 'Ravi', password: 'demo-pass', mobile: '9000000001', state: 'AP', district: 'Guntur' }
  const farmer = { ...user, village: 'Demo', farmSize: 2, crops: 'Chilli' }
  const { token: owner } = await request('auth/register/farmer', 201, null, farmer)
  await request('auth/register/farmer', 409, null, farmer)
  await request('crop-diagnoses', 503, owner, {})
  const buyer = { ...user, name: 'Uma', mobile: '9000000002', businessName: 'Fresh', buyerType: 'Retail', location: 'Guntur' }
  await request('auth/register/buyer', 201, null, buyer)
  const { token } = await request('auth/login', 200, null, buyer)
  const lot = { cropName: 'Chilli', category: 'Vegetables', quantity: 20, unit: 'kg', expectedPrice: 50, availabilityDate: '2027-01-01', pickupLocation: 'Guntur' }
  await request('listings', 403, token, lot)
  await request('listings', 400, owner, { ...lot, quantity: -1 })
  const { listing } = await request('listings', 201, owner, lot)
  const matches = await request('listings?search=chilli&minPrice=50&maxPrice=50', 200)
  assert.equal(matches.listings[0]?.id, listing.id)
  const outside = await request('listings?minPrice=51&maxPrice=60', 200)
  assert.deepEqual(outside.listings, [])
  await request('listings?minPrice=60&maxPrice=50', 400)
  await request('listings?minPrice=oops', 400)
  const path = 'listings/' + listing.id + '/offers'
  const bid = { offeredPrice: 48, requestedQuantity: 20 }
  await request(path, 400, token, { ...bid, requestedQuantity: 21 })
  const first = await request(path, 201, token, bid)
  await request('offers/' + first.offer.id + '/status', 200, owner, { status: 'REJECTED' }, 'PATCH')
  assert.equal((await request('listings', 200)).listings[0].id, listing.id)
  const second = await request(path, 201, token, bid)
  const resolve = 'offers/' + second.offer.id + '/status'
  await request(resolve, 200, owner, { status: 'ACCEPTED' }, 'PATCH')
  await request(resolve, 409, owner, { status: 'ACCEPTED' }, 'PATCH')
  for (const auth of [owner, token]) {
    const { orders } = await request('orders/mine', 200, auth)
    assert.equal(orders.length, 1)
    assert.equal(orders[0].agreedPrice, 48)
  }
  assert.equal(await prisma.order.count(), 1)
})
