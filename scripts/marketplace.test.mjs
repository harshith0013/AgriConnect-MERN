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
  await t.test('only supplied emails must be unique across buyers', async () => {
    await request('auth/register/buyer', 201, null, { ...buyer, mobile: '9000000003' })
    const email = 'buyer@example.test'
    await request('auth/register/buyer', 201, null, { ...buyer, mobile: '9000000004', email })
    await request('auth/register/buyer', 409, null, { ...buyer, mobile: '9000000005', email })
    assert.equal(await prisma.user.count({ where: { email } }), 1)
    assert.equal(await prisma.user.count({ where: { mobile: '9000000005' } }), 0)
  })
  const { token } = await request('auth/login', 200, null, buyer)
  const lot = { cropName: 'Chilli', category: 'Vegetables', quantity: 20, unit: 'kg', expectedPrice: 50, availabilityDate: '2027-01-01', pickupLocation: 'Guntur' }
  await request('listings', 403, token, lot)
  await request('listings', 400, owner, { ...lot, quantity: -1 })
  const { listing } = await request('listings', 201, owner, lot)
  await t.test('search, category and inclusive price limits all apply together', async () => {
    const query = 'listings?search=chilli&category=Vegetables&minPrice=50&maxPrice=50'
    const matches = await request(query, 200)
    assert.deepEqual(matches.listings.map(item => item.id), [listing.id])
    for (const miss of [
      query.replace('Vegetables', 'Fruit'),
      query.replace('chilli', 'tomato'),
      'listings?minPrice=51&maxPrice=60',
      'listings?minPrice=30&maxPrice=49'
    ]) {
      assert.deepEqual((await request(miss, 200)).listings, [])
    }
    const invalid = await request('listings?minPrice=60&maxPrice=50', 400)
    assert.equal(invalid.error, 'Minimum price exceeds maximum price')
    await request('listings?minPrice=oops', 400)
  })
  const path = 'listings/' + listing.id + '/offers'
  const bid = { offeredPrice: 48, requestedQuantity: 20 }
  await request(path, 400, token, { ...bid, requestedQuantity: 21 })
  const first = await request(path, 201, token, bid)
  await request('offers/' + first.offer.id + '/status', 200, owner, { status: 'REJECTED' }, 'PATCH')
  await t.test('rejection restores availability without creating an order', async () => {
    const detail = await request('listings/' + listing.id, 200)
    assert.equal(detail.listing.status, 'AVAILABLE')
    assert.equal((await request('listings', 200)).listings[0].id, listing.id)
    const rejected = await prisma.offer.findUniqueOrThrow({ where: { id: first.offer.id } })
    assert.equal(rejected.status, 'REJECTED')
    assert.equal(await prisma.order.count(), 0)
  })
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
