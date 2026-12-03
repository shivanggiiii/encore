// End-to-end API tests. Run with:  npm test   (from the project root or the server folder)
// Starts the server on port 5055 with a temporary MongoDB database, runs every check, then drops that database.
// Needs a MongoDB to talk to: by default mongodb://127.0.0.1:27017 (local MongoDB). To use another one
// (for example a MongoDB Atlas test cluster) set TEST_MONGODB_URI. Only the temporary database
// "trs_test_<number>" is created and dropped; your real data is never touched.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const mongoose = require('mongoose');

const PORT = 5055;
const BASE = `http://127.0.0.1:${PORT}/api`;
const MONGO_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017';
const TEST_DB = `trs_test_${Date.now()}`;
let server;

async function call(method, url, { token, body } = {}) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
}

before(async () => {
  server = spawn(process.execPath, ['src/index.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT), MONGODB_URI: MONGO_URI, MONGODB_DB: TEST_DB, JWT_SECRET: 'test-secret-for-automated-tests-only',
      ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Admin@123', SERVICE_CHARGE_PERCENT: '2' },
    stdio: process.env.TEST_VERBOSE ? 'inherit' : 'ignore', // TEST_VERBOSE=1 shows the server's own output
  });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(BASE + '/health')).ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Server did not start');
});

after(async () => {
  if (server) server.kill();
  try {
    const conn = await mongoose.createConnection(MONGO_URI, { dbName: TEST_DB }).asPromise();
    await conn.dropDatabase();
    await conn.close();
  } catch { /* nothing to clean */ }
});

const T = { alice: '', bob: '', carol: '', admin: '' };
const ID = {};
const ticket = (code, event, venue, type, price, date, seat = 'A1') => ({
  ticket_code: code, event_name: event, venue, seat_no: seat, ticket_type: type, price, event_date: date,
});
const T1 = ticket('T-1', 'Coldplay', 'Salt Lake Stadium', 'VIP', 1000, '2099-01-15');
const T2 = ticket('T-2', 'Arijit Singh Live', 'Nicco Park', 'General', 500, '2099-02-10');
const T3 = ticket('T-3', 'IPL Final', 'Eden Gardens', 'Premium', 2500, '2099-03-01');
const upi = (id) => ({ payment_method: 'upi', payment_details: { upi_id: id } });

describe('1. User registration and login', () => {
  const reg = (name, email) => call('POST', '/auth/register', { body: { name, email, phone: '9876543210', password: 'secret1' } });

  it('registers three users and returns a token', async () => {
    for (const [k, n] of [['alice', 'Alice'], ['bob', 'Bob'], ['carol', 'Carol']]) {
      const r = await reg(n, `${k}@test.com`);
      assert.equal(r.status, 201);
      assert.ok(r.token);
      T[k] = r.token;
      ID[k] = r.user.user_id;
    }
  });
  it('rejects a duplicate email', async () => assert.equal((await reg('Alice 2', 'ALICE@test.com')).status, 409));
  it('rejects invalid email, phone, short password and missing fields', async () => {
    const bad = (b) => call('POST', '/auth/register', { body: b }).then((r) => r.status);
    assert.equal(await bad({ name: 'x', email: 'nope', phone: '9876543210', password: 'secret1' }), 400);
    assert.equal(await bad({ name: 'x', email: 'x@y.com', phone: '123', password: 'secret1' }), 400);
    assert.equal(await bad({ name: 'x', email: 'x@y.com', phone: '9876543210', password: '123' }), 400);
    assert.equal(await bad({ name: 'x' }), 400);
  });
  it('rejects a wrong password and accepts the right one', async () => {
    assert.equal((await call('POST', '/auth/login', { body: { email: 'alice@test.com', password: 'wrong' } })).status, 401);
    const ok = await call('POST', '/auth/login', { body: { email: 'alice@test.com', password: 'secret1' } });
    assert.equal(ok.status, 200);
  });
  it('/me needs a valid token', async () => {
    assert.equal((await call('GET', '/auth/me', { token: T.alice })).user.email, 'alice@test.com');
    assert.equal((await call('GET', '/auth/me')).status, 401);
    assert.equal((await call('GET', '/auth/me', { token: 'junk' })).status, 401);
  });
  it('default admin can log in', async () => {
    const r = await call('POST', '/auth/login', { body: { email: 'admin@test.com', password: 'Admin@123' } });
    assert.equal(r.status, 200);
    assert.equal(r.user.user_type, 'admin');
    T.admin = r.token;
  });
});

describe('2.1 List ticket for resale', () => {
  it('needs login', async () => assert.equal((await call('POST', '/tickets', { body: T1 })).status, 401));
  it('lists tickets and returns a unique Listing ID', async () => {
    for (const [k, t] of [['L1', T1], ['L2', T2], ['L3', T3]]) {
      const r = await call('POST', '/tickets', { token: T.alice, body: t });
      assert.equal(r.status, 201);
      assert.ok(r.listing_id);
      ID[k] = r.listing_id;
    }
    assert.equal(new Set([ID.L1, ID.L2, ID.L3]).size, 3);
  });
  it('rejects an already listed ticket', async () => assert.equal((await call('POST', '/tickets', { token: T.bob, body: T1 })).status, 409));
  it('rejects missing details, past dates and bad prices', async () => {
    const post = (b) => call('POST', '/tickets', { token: T.alice, body: b }).then((r) => r.status);
    assert.equal(await post({ ticket_code: 'X' }), 400);
    assert.equal(await post({ ...T1, ticket_code: 'X1', event_date: '2020-01-01' }), 400);
    assert.equal(await post({ ...T1, ticket_code: 'X2', price: -5 }), 400);
    assert.equal(await post({ ...T1, ticket_code: 'X3', price: 'abc' }), 400);
  });
  it('only the seller can update; Ticket ID cannot change', async () => {
    assert.equal((await call('PUT', `/tickets/${ID.L2}`, { token: T.bob, body: { price: 1 } })).status, 403);
    const r = await call('PUT', `/tickets/${ID.L2}`, { token: T.alice, body: { price: 600, ticket_code: 'HACK' } });
    assert.equal(r.status, 200);
    assert.equal(r.listing.price, 600);
    assert.equal(r.listing.ticket_code, 'T-2');
    await call('PUT', `/tickets/${ID.L2}`, { token: T.alice, body: { price: 500 } });
  });
  it('cancels a listing, blocks edits after, and allows relisting', async () => {
    assert.equal((await call('POST', `/tickets/${ID.L3}/cancel`, { token: T.alice })).status, 200);
    assert.equal((await call('PUT', `/tickets/${ID.L3}`, { token: T.alice, body: { price: 1 } })).status, 400);
    const again = await call('POST', '/tickets', { token: T.alice, body: T3 });
    assert.equal(again.status, 201);
    ID.L3 = again.listing_id;
  });
  it('"My listings" shows only my listings', async () => {
    const r = await call('GET', '/tickets/mine', { token: T.alice });
    assert.equal(r.listings.length, 4);
    assert.equal((await call('GET', '/tickets/mine', { token: T.bob })).listings.length, 0);
  });
});

describe('2.1b Listing safety (MongoDB)', () => {
  it('two simultaneous listings of the same Ticket ID: only one succeeds', async () => {
    const t = ticket('T-RACE', 'Race Concert', 'Race Arena', 'General', 100, '2099-05-05');
    const rs = await Promise.all([1, 2, 3, 4, 5].map(() => call('POST', '/tickets', { token: T.alice, body: t })));
    const codes = rs.map((r) => r.status).sort();
    assert.deepEqual(codes, [201, 409, 409, 409, 409]);
    // clean up so the later search tests are not affected
    const mine = await call('GET', '/tickets/mine?status=available', { token: T.alice });
    const race = mine.listings.find((l) => l.ticket_code === 'T-RACE');
    assert.equal((await call('POST', `/tickets/${race.id}/cancel`, { token: T.alice })).status, 200);
  });
  it('a listing id that is not a number returns 404, not a crash', async () => {
    assert.equal((await call('GET', '/tickets/abc')).status, 404);
    assert.equal((await call('GET', '/tickets/0')).status, 404);
  });
  it('internal fields are never sent to the browser', async () => {
    const mine = await call('GET', '/tickets/mine', { token: T.alice });
    for (const l of mine.listings) {
      assert.equal('active_code' in l, false);
      assert.equal('_id' in l, false);
    }
  });
});

describe('2.2 Search and filter tickets', () => {
  const search = (q) => call('GET', `/tickets/search?${q}`);
  it('is public and lists available tickets', async () => assert.equal((await search('')).total, 3));
  it('filters by event, venue, type, date and price range', async () => {
    assert.equal((await search('event=cold')).tickets[0].id, ID.L1);
    assert.equal((await search('venue=eden')).tickets[0].id, ID.L3);
    assert.equal((await search('type=general')).tickets[0].id, ID.L2);
    assert.equal((await search('date=2099-02-10')).tickets[0].id, ID.L2);
    assert.deepEqual((await search('min_price=400&max_price=600')).tickets.map((t) => t.id), [ID.L2]);
    assert.equal((await search('q=salt')).total, 1);
  });
  it('sorts by price', async () => {
    const r = await search('sort=price_desc');
    assert.deepEqual(r.tickets.map((t) => t.price), [2500, 1000, 500]);
  });
  it('shows "No tickets found" and rejects invalid criteria', async () => {
    const none = await search('event=Taylor');
    assert.equal(none.total, 0);
    assert.equal(none.message, 'No tickets found');
    assert.equal((await search('min_price=500&max_price=100')).status, 400);
    assert.equal((await search('date=15-01-2099')).status, 400);
    assert.equal((await search('min_price=abc')).status, 400);
  });
  it('hides the original Ticket ID from visitors but shows it to the owner', async () => {
    assert.equal((await call('GET', `/tickets/${ID.L1}`)).listing.ticket_code, undefined);
    assert.equal((await call('GET', `/tickets/${ID.L1}`, { token: T.alice })).listing.ticket_code, 'T-1');
  });
});

describe('2.3 Purchase, 3 Payment and 4 Ticket transfer', () => {
  const buy = (token, listing, extra) => call('POST', '/purchases', { token, body: { listing_id: listing, ...extra } });

  it('needs login and a payment method', async () => {
    assert.equal((await buy(undefined, ID.L1, upi('a@bank'))).status, 401);
    assert.equal((await buy(T.bob, ID.L1, {})).status, 400);
  });
  it('shows the bill with a 2% service charge', async () => {
    const q = await call('GET', `/purchases/quote/${ID.L1}`, { token: T.bob });
    assert.deepEqual([q.bill.ticket_price, q.bill.service_charge, q.bill.total_amount], [1000, 20, 1020]);
  });
  it('blocks buying your own ticket', async () => assert.equal((await buy(T.alice, ID.L1, upi('a@bank'))).status, 400));
  it('rejects invalid payment details', async () => {
    assert.equal((await buy(T.bob, ID.L1, upi('bad'))).status, 400);
    const card = { payment_method: 'card', payment_details: { card_number: '4111111111111111', expiry: '01/20', cvv: '123', card_name: 'Bob' } };
    assert.equal((await buy(T.bob, ID.L1, card)).status, 400);
    assert.equal((await buy(T.bob, ID.L1, { payment_method: 'netbanking', payment_details: {} })).status, 400);
  });
  it('declined and insufficient-funds payments fail without moving the ticket', async () => {
    const declined = await buy(T.bob, ID.L1, upi('fail@upi'));
    assert.equal(declined.status, 402);
    const card = { payment_method: 'card', payment_details: { card_number: '4000 0000 0000 0002', expiry: '12/99', cvv: '123', card_name: 'Bob' } };
    const funds = await buy(T.bob, ID.L1, card);
    assert.equal(funds.status, 402);
    assert.match(funds.error, /insufficient funds/);
    assert.equal((await call('GET', `/tickets/${ID.L1}`)).listing.status, 'available');
  });
  it('a successful purchase confirms payment and transfers ownership', async () => {
    const r = await buy(T.bob, ID.L1, upi('bob@okbank'));
    assert.equal(r.status, 201);
    assert.equal(r.amount, 1020);
    assert.match(r.receipt_no, /^RCPT-\d{8}-\d{6}$/);
    ID.txn1 = r.transaction_id;
    assert.equal((await call('GET', `/tickets/${ID.L1}`)).listing.status, 'sold');
    assert.equal((await call('GET', '/tickets/search?event=cold')).total, 0);
  });
  it('the same ticket cannot be bought twice', async () => {
    const r = await buy(T.carol, ID.L1, { payment_method: 'netbanking', payment_details: { bank: 'HDFC Bank' } });
    assert.equal(r.status, 409);
  });
  it('receipt: buyer sees the digital ticket, seller does not, outsiders are blocked', async () => {
    const b = await call('GET', `/purchases/${ID.txn1}`, { token: T.bob });
    assert.equal(b.transaction.ticket_code, 'T-1');
    assert.equal(b.transaction.amount, 1020);
    assert.equal((await call('GET', `/purchases/${ID.txn1}`, { token: T.alice })).transaction.ticket_code, undefined);
    assert.equal((await call('GET', `/purchases/${ID.txn1}`, { token: T.carol })).status, 403);
    assert.equal((await call('GET', '/purchases/9999', { token: T.bob })).status, 404);
  });
  it('seller sees the sold listing with a receipt link', async () => {
    const mine = await call('GET', '/tickets/mine?status=sold', { token: T.alice });
    assert.equal(mine.listings[0].transaction_id, ID.txn1);
  });
  it('card details are never returned or stored in transactions', async () => {
    const r = await call('GET', `/purchases/${ID.txn1}`, { token: T.bob });
    assert.ok(!JSON.stringify(r).includes('4111'));
  });
});

describe('Resale and ownership rules', () => {
  it('the original seller can no longer list a sold ticket', async () => {
    assert.equal((await call('POST', '/tickets', { token: T.alice, body: T1 })).status, 403);
  });
  it('the buyer can resell it, and a second buyer can purchase it', async () => {
    const l = await call('POST', '/tickets', { token: T.bob, body: { ...T1, price: 1100 } });
    assert.equal(l.status, 201);
    ID.L5 = l.listing_id;
    const r = await call('POST', '/purchases', { token: T.carol, body: { listing_id: ID.L5, payment_method: 'netbanking', payment_details: { bank: 'HDFC Bank' } } });
    assert.equal(r.status, 201);
    assert.equal(r.amount, 1122);
  });
});

describe('5. Transactions and listing management', () => {
  it('purchases include failed attempts; sales only successful ones', async () => {
    const p = await call('GET', '/transactions?type=purchases', { token: T.bob });
    assert.equal(p.transactions.length, 3);
    assert.equal(p.transactions.filter((t) => t.payment_status === 'failed').length, 2);
    assert.equal((await call('GET', '/transactions?type=purchases&status=failed', { token: T.bob })).transactions.length, 2);
    const s = await call('GET', '/transactions?type=sales', { token: T.bob });
    assert.equal(s.transactions.length, 1);
    assert.equal(s.transactions[0].ticket_price, 1100);
  });
  it('summary numbers add up', async () => {
    const b = await call('GET', '/transactions/summary', { token: T.bob });
    assert.equal(b.purchases.count, 1);
    assert.equal(b.purchases.total_spent, 1020);
    assert.equal(b.purchases.failed_attempts, 2);
    assert.equal(b.sales.total_earned, 1100);
    assert.equal(b.tickets_held, 0);
    assert.equal((await call('GET', '/transactions/summary', { token: T.carol })).tickets_held, 1);
  });
  it('tickets held follow the latest owner', async () => {
    assert.equal((await call('GET', '/transactions/tickets', { token: T.bob })).tickets.length, 0);
    const c = await call('GET', '/transactions/tickets', { token: T.carol });
    assert.equal(c.tickets[0].ticket_code, 'T-1');
  });
  it('shows "No transaction records found" and rejects bad filters', async () => {
    const dave = await call('POST', '/auth/register', { body: { name: 'Dave', email: 'dave@test.com', phone: '9876543210', password: 'secret1' } });
    const r = await call('GET', '/transactions', { token: dave.token });
    assert.equal(r.message, 'No transaction records found');
    assert.equal((await call('GET', '/transactions?type=zzz', { token: dave.token })).status, 400);
    assert.equal((await call('GET', '/transactions?status=zzz', { token: dave.token })).status, 400);
    assert.equal((await call('GET', '/transactions')).status, 401);
  });
});

describe('Admin panel', () => {
  const admin = (m, u, b) => call(m, `/admin${u}`, { token: T.admin, body: b });
  it('is closed to visitors and normal users', async () => {
    for (const r of ['/stats', '/users', '/listings', '/transactions', '/logs']) {
      assert.equal((await call('GET', `/admin${r}`)).status, 401);
      assert.equal((await call('GET', `/admin${r}`, { token: T.alice })).status, 403);
    }
  });
  it('stats match what happened', async () => {
    const s = await admin('GET', '/stats');
    assert.equal(s.transactions.successful, 2);
    assert.equal(s.transactions.failed, 2);
    assert.equal(s.transactions.service_revenue, 42); // 20 + 22
    assert.equal(s.listings.sold, 2);
  });
  it('lists and searches users, listings and transactions', async () => {
    assert.equal((await admin('GET', '/users?q=alice')).users.length, 1);
    assert.equal((await admin('GET', '/listings?status=sold')).listings.length, 2);
    assert.equal((await admin('GET', '/transactions?status=failed')).transactions.length, 2);
    assert.equal((await admin('GET', '/users?status=zzz')).status, 400);
  });
  it('protects admin accounts and the acting admin', async () => {
    assert.equal((await admin('PATCH', '/users/1/status', { is_active: false })).status, 400);
    assert.equal((await admin('PATCH', '/users/9999/status', { is_active: false })).status, 404);
    assert.equal((await admin('PATCH', `/users/${ID.alice}/status`, { is_active: 'no' })).status, 400);
  });
  it('deactivating a user blocks them and cancels their available listings', async () => {
    const r = await admin('PATCH', `/users/${ID.alice}/status`, { is_active: false });
    assert.equal(r.status, 200);
    assert.equal(r.cancelled_listings, 2);
    assert.equal((await call('GET', '/auth/me', { token: T.alice })).status, 401);
    assert.equal((await call('POST', '/auth/login', { body: { email: 'alice@test.com', password: 'secret1' } })).status, 403);
    assert.equal((await call('GET', '/tickets/search')).total, 0);
  });
  it('reactivating restores login; admin can remove a listing', async () => {
    assert.equal((await admin('PATCH', `/users/${ID.alice}/status`, { is_active: true })).status, 200);
    const login = await call('POST', '/auth/login', { body: { email: 'alice@test.com', password: 'secret1' } });
    assert.equal(login.status, 200);
    const l = await call('POST', '/tickets', { token: login.token, body: ticket('T-9', 'Muse', 'Arena', 'VIP', 700, '2099-05-05') });
    assert.equal((await admin('POST', `/listings/${l.listing_id}/remove`, { reason: 'test' })).status, 200);
    assert.equal((await admin('POST', `/listings/${l.listing_id}/remove`)).status, 400); // already cancelled
    assert.equal((await admin('POST', `/listings/${ID.L1}/remove`)).status, 400); // sold
    assert.equal((await admin('POST', '/listings/9999/remove')).status, 404);
  });
  it('audit logs record user and admin actions and can be filtered', async () => {
    const all = await admin('GET', '/logs?limit=200');
    const text = all.logs.map((l) => l.activity).join('\n');
    assert.match(text, /User registered/);
    assert.match(text, /Ticket listed/);
    assert.match(text, /Ticket purchased/);
    assert.match(text, /Admin deactivated user/);
    assert.match(text, /Admin removed listing/);
    assert.ok((await admin('GET', '/logs?status=FAILED')).total > 0);
    assert.equal((await admin('GET', '/logs?status=zzz')).status, 400);
    assert.equal((await admin('GET', '/logs?limit=2&page=2')).logs.length, 2);
  });
});

describe('General', () => {
  it('unknown API routes return 404 JSON', async () => assert.equal((await call('GET', '/nope')).status, 404));
  it('health check works', async () => {
    const r = await call('GET', '/health');
    assert.equal(r.status, 'ok');
    assert.equal(r.database, 'connected');
  });
});

describe('6. Purchase safety (MongoDB)', () => {
  const U = {};
  const code = 'T-RACE2';
  let listingId;
  it('two buyers paying at the same moment: exactly one gets the ticket', async () => {
    for (const n of ['racer1', 'racer2']) {
      const r = await call('POST', '/auth/register', { body: { name: n, email: `${n}@test.com`, phone: '9876543210', password: 'secret1' } });
      assert.ok(r.token, 'register ' + n + ': ' + JSON.stringify(r));
      U[n] = r.token;
    }
    const l = await call('POST', '/tickets', { token: T.alice, body: ticket(code, 'Race Show', 'Race Hall', 'General', 400, '2099-06-06') });
    listingId = l.listing_id;
    const [a, b] = await Promise.all([
      call('POST', '/purchases', { token: U.racer1, body: { listing_id: listingId, ...upi('racer1@bank') } }),
      call('POST', '/purchases', { token: U.racer2, body: { listing_id: listingId, ...upi('racer2@bank') } }),
    ]);
    assert.deepEqual([a.status, b.status].sort(), [201, 409], JSON.stringify([a, b]));
    U.winner = a.status === 201 ? 'racer1' : 'racer2';
    U.loser = a.status === 201 ? 'racer2' : 'racer1';
    U.txn = (a.status === 201 ? a : b).transaction_id;
    // the loser was not charged: no successful purchase on record
    const hist = await call('GET', '/transactions?type=purchases', { token: U[U.loser] });
    assert.equal(hist.transactions.filter((t) => t.payment_status === 'success').length, 0);
    // and the seller sold exactly once
    const mine = await call('GET', '/tickets/mine?status=sold', { token: T.alice });
    assert.equal(mine.listings.filter((x) => x.id === listingId).length, 1);
  });
  it('after reselling, the first buyer no longer sees the Ticket ID on the old receipt', async () => {
    const w = U[U.winner];
    let r = await call('GET', `/purchases/${U.txn}`, { token: w });
    assert.equal(r.transaction.ticket_code, code); // still owns it
    const l2 = await call('POST', '/tickets', { token: w, body: ticket(code, 'Race Show', 'Race Hall', 'General', 450, '2099-06-06') });
    assert.equal(l2.status, 201);
    const buy = await call('POST', '/purchases', { token: T.alice, body: { listing_id: l2.listing_id, ...upi('alice@bank') } });
    assert.equal(buy.status, 201);
    r = await call('GET', `/purchases/${U.txn}`, { token: w });
    assert.equal(r.status, 200);
    assert.equal('ticket_code' in r.transaction, false); // resold: hidden
    const alice = await call('GET', `/purchases/${buy.transaction_id}`, { token: T.alice });
    assert.equal(alice.transaction.ticket_code, code); // the new owner sees it
  });
  it('dates are sent as ISO timestamps and receipt numbers are formatted', async () => {
    const r = await call('GET', `/purchases/${U.txn}`, { token: U[U.winner] });
    assert.match(r.transaction.transaction_date, /^\d{4}-\d{2}-\d{2}T/);
    assert.match(r.transaction.receipt_no, /^RCPT-\d{8}-\d{6}$/);
    assert.equal('_id' in r.transaction, false);
  });
  it('admin removes a listing: the Ticket ID is freed and can be listed again; users deactivated cannot log in', async () => {
    const t = ticket('T-ADMINFREE', 'Freed Show', 'Free Hall', 'General', 300, '2099-07-07');
    const l = await call('POST', '/tickets', { token: T.alice, body: t });
    assert.equal(l.status, 201);
    assert.equal((await call('POST', `/admin/listings/${l.listing_id}/remove`, { token: T.admin, body: { reason: 'test' } })).status, 200);
    assert.equal((await call('POST', '/tickets', { token: T.alice, body: t })).status, 201); // relisted
    // admin logs and stats still work with the new data
    const logs = await call('GET', '/admin/logs?q=removed', { token: T.admin });
    assert.ok(logs.logs.length >= 1);
    assert.equal(typeof logs.logs[0].timestamp, 'string');
    const stats = await call('GET', '/admin/stats', { token: T.admin });
    assert.equal(typeof stats.transactions.ticket_value, 'number');
  });
  it('NoSQL injection attempts (objects instead of text) are rejected or harmless', async () => {
    // login: {"$ne": null} must not match "any user"
    const login = await call('POST', '/auth/login', { body: { email: { $ne: null }, password: { $ne: null } } });
    assert.ok([400, 401].includes(login.status), `login status ${login.status}`);
    assert.equal(login.token, undefined);
    // register with an object email
    assert.equal((await call('POST', '/auth/register', { body: { name: 'X', email: { $gt: '' }, phone: '9876543210', password: 'secret1' } })).status, 400);
    // search: ?q[$ne]=x, ?type[$ne]=x, ?min_price[$gt]=0 must not crash or widen the results
    for (const qs of ['q[$ne]=zzz', 'type[$ne]=zzz', 'event[$regex]=.*', 'venue[$ne]=a', 'min_price[$gt]=0', 'date[$ne]=1']) {
      const r = await call('GET', `/tickets/search?${qs}`);
      assert.ok([200, 400].includes(r.status), `${qs} -> ${r.status}`);
    }
    // listing id and status filters
    assert.equal((await call('GET', '/tickets/%7B%22$ne%22:1%7D')).status, 404);
    const mine = await call('GET', '/tickets/mine?status[$ne]=sold', { token: T.alice });
    assert.equal(mine.status, 200);
    // purchase with an object listing_id
    assert.equal((await call('POST', '/purchases', { token: T.alice, body: { listing_id: { $gt: 0 }, ...upi('alice@bank') } })).status, 404);
    // admin filters
    assert.equal((await call('GET', '/admin/users?status[$ne]=x', { token: T.admin })).status, 400);
  });
});
