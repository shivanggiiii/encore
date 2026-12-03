// Optional demo data:  npm run seed   (from the project root or the server folder)
// Adds 3 demo users, ticket listings, a few completed sales and one failed payment so every page has something to show.
// Safe to run more than once: it does nothing if the demo users already exist.
require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDB } = require('./connection');
const { User, Ticket, Transaction, createWithId } = require('../models');
const { logAction } = require('../utils/logger');
const { seedAdmin } = require('./seedAdmin');
const { todayStr } = require('../utils/dates');

const PASSWORD = 'Demo@123';
const USERS = [
  ['Aarav Sharma', 'aarav@demo.com', '9830012345', 'Kolkata'],
  ['Diya Roy', 'diya@demo.com', '9830067890', 'Kolkata'],
  ['Kabir Das', 'kabir@demo.com', '9830011122', 'Delhi'],
];

const day = (n) => todayStr(n);
const round2 = (n) => Math.round(n * 100) / 100;
const percent = Number(process.env.SERVICE_CHARGE_PERCENT || 2);

async function run() {
  if (await User.exists({ email: USERS[0][1] })) {
    console.log('Demo data already exists. Nothing to do.');
    return false;
  }

  const hash = bcrypt.hashSync(PASSWORD, 10);
  const ids = [];
  for (const [name, email, phone, address] of USERS) {
    const u = await createWithId(User, 'users', 'user_id', { name, email, phone, address, password_hash: hash, user_type: 'user' });
    await logAction(u.user_id, 'User registered (demo data)');
    ids.push(u.user_id);
  }
  const [aarav, diya, kabir] = ids;

  // [seller, event, venue, seat, type, price, days from today, ticket id]
  const listings = [
    [aarav, 'Sunset Rock Festival', 'Salt Lake Stadium, Kolkata', 'A12', 'VIP', 5000, 30, 'SRF-1001'],
    [aarav, 'Indie Night Live', 'Nicco Park, Kolkata', 'G3', 'Premium', 3000, 45, 'INL-2001'],
    [aarav, 'Premier Cricket Final', 'Eden Gardens, Kolkata', 'H9', 'General', 2500, 60, 'PCF-3001'],
    [aarav, 'Classical Evening', 'Kala Mandir, Kolkata', 'D4', 'Balcony', 1200, 20, 'CLE-4001'],
    [diya, 'Electronic Music Festival', 'Vagator Beach, Goa', 'Standing 14', 'Standing', 1800, 90, 'EMF-5001'],
    [diya, 'Stand-up Comedy Night', 'Jawaharlal Nehru Stadium, Delhi', 'C22', 'General', 900, 15, 'SCN-6001'],
    [diya, 'Folk and Fusion Concert', 'Kala Academy, Goa', 'B7', 'Premium', 2200, 75, 'FFC-7001'],
    [kabir, 'Tech Summit 2027', 'Bangalore International Centre', 'T18', 'General', 1500, 120, 'TSM-8001'],
    [kabir, 'Jazz by the Bay', 'Mahalaxmi Racecourse, Mumbai', 'C22', 'Balcony', 6500, 50, 'JBB-9001'],
    [kabir, 'Food and Music Carnival', 'Maidan Grounds, Kolkata', 'E5', 'VIP', 4200, 35, 'FMC-1101'],
    // sold below
    [aarav, 'Rock Legends Reunion', 'Netaji Indoor Stadium, Kolkata', 'F6', 'Premium', 3500, 25, 'RLR-1201'],
    [kabir, 'Symphony Under the Stars', 'Victoria Memorial Lawns, Kolkata', 'B2', 'VIP', 4800, 40, 'SUS-1301'],
  ];
  const ticketIds = [];
  for (const [seller, event, venue, seat, type, price, d, code] of listings) {
    const t = await createWithId(Ticket, 'tickets', 'id', {
      ticket_code: code, active_code: code, seller_id: seller, owner_id: seller,
      event_name: event, event_date: day(d), venue, seat_no: seat, ticket_type: type, price,
    });
    await logAction(seller, `Ticket listed (listing ${t.id}, ticket ${code})`);
    ticketIds.push(t.id);
  }

  const stamp = todayStr().replace(/-/g, '');
  async function sell(ticketId, buyer, method) {
    const t = await Ticket.findOne({ id: ticketId }).lean();
    const charge = round2((t.price * percent) / 100);
    const amount = round2(t.price + charge);
    // sold: new owner, and the Ticket ID is no longer an "active listing"
    await Ticket.updateOne({ id: ticketId }, { $set: { status: 'sold', owner_id: buyer }, $unset: { active_code: 1 } });
    const txn = await createWithId(Transaction, 'transactions', 'transaction_id', {
      ticket_id: ticketId, buyer_id: buyer, seller_id: t.seller_id, ticket_price: t.price, service_charge: charge,
      amount, payment_method: method, payment_status: 'success',
    });
    await Transaction.updateOne({ transaction_id: txn.transaction_id }, { $set: { receipt_no: `RCPT-${stamp}-${String(txn.transaction_id).padStart(6, '0')}` } });
    await logAction(buyer, `Ticket purchased: listing ${ticketId}, transaction ${txn.transaction_id}, amount ${amount}`);
    await logAction(t.seller_id, `Ticket sold: listing ${ticketId}, transaction ${txn.transaction_id}`);
  }

  // One failed payment attempt (the ticket stays available)
  const t0 = await Ticket.findOne({ id: ticketIds[3] }).lean();
  const failCharge = round2((t0.price * percent) / 100);
  const failTxn = await createWithId(Transaction, 'transactions', 'transaction_id', {
    ticket_id: t0.id, buyer_id: diya, seller_id: t0.seller_id, ticket_price: t0.price, service_charge: failCharge,
    amount: round2(t0.price + failCharge), payment_method: 'card', payment_status: 'failed',
  });
  await logAction(diya, `Purchase failed for listing ${t0.id}: Payment failed: insufficient funds (transaction ${failTxn.transaction_id})`, 'FAILED');

  await sell(ticketIds[10], diya, 'upi'); // Aarav sold to Diya
  await sell(ticketIds[11], aarav, 'netbanking'); // Kabir sold to Aarav
  return true;
}

(async () => {
  await connectDB();
  await seedAdmin();
  const added = await run();
  if (added) {
    console.log('Demo data added.');
    console.log('Demo logins (password for all: ' + PASSWORD + '):');
    USERS.forEach(([name, email]) => console.log(`  ${email}  (${name})`));
    console.log('Admin login: ' + (process.env.ADMIN_EMAIL || 'admin@encore.app') + ' / ' + (process.env.ADMIN_PASSWORD || 'Admin@123'));
  }
  await mongoose.disconnect();
})().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
