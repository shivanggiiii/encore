const express = require('express');
const { Ticket, Transaction, HIDE } = require('../models');
const { authenticate } = require('../middleware/auth');
const { nameMap } = require('../utils/lookup');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(authenticate);

const round2 = (n) => Math.round(n * 100) / 100;

// Count and total of a group of transactions: { c, total }.
// The total is added up here instead of with a MongoDB $group/$sum so it behaves the same on every MongoDB
// (one user's own transactions are only a handful of rows).
async function countAndSum(match, field) {
  const rows = await Transaction.find(match).select(`${field} -_id`).lean();
  return { c: rows.length, total: rows.reduce((sum, r) => sum + r[field], 0) };
}

// Tickets the user bought and still holds (not resold).
// A physical ticket (ticket_code) can have several listings over time; only the NEWEST one counts.
async function heldTickets(uid) {
  const candidates = await Ticket.find({ owner_id: uid, status: 'sold', seller_id: { $ne: uid } }).select(HIDE).lean();
  if (candidates.length === 0) return [];
  const rows = await Ticket.find({ ticket_code: { $in: candidates.map((t) => t.ticket_code) } }).select('id ticket_code -_id').lean();
  const newest = new Map();
  for (const r of rows) if (!newest.has(r.ticket_code) || r.id > newest.get(r.ticket_code)) newest.set(r.ticket_code, r.id);
  return candidates.filter((t) => newest.get(t.ticket_code) === t.id);
}

// Dashboard numbers: listings by status, purchases, sales, tickets held
router.get('/summary', asyncHandler(async (req, res) => {
  const uid = req.user.user_id;
  const listings = { available: 0, sold: 0, cancelled: 0 };
  for (const status of Object.keys(listings)) listings[status] = await Ticket.countDocuments({ seller_id: uid, status });

  const bought = await countAndSum({ buyer_id: uid, payment_status: 'success' }, 'amount');
  const failed = await Transaction.countDocuments({ buyer_id: uid, payment_status: 'failed' });
  const sold = await countAndSum({ seller_id: uid, payment_status: 'success' }, 'ticket_price');
  const held = (await heldTickets(uid)).length;

  res.json({
    listings,
    purchases: { count: bought.c, total_spent: round2(bought.total), failed_attempts: failed },
    sales: { count: sold.c, total_earned: round2(sold.total) },
    tickets_held: held,
  });
}));

// Tickets I bought and still hold (not resold): the buyer's digital tickets
router.get('/tickets', asyncHandler(async (req, res) => {
  const uid = req.user.user_id;
  const held = (await heldTickets(uid)).sort((a, b) => (a.event_date < b.event_date ? -1 : a.event_date > b.event_date ? 1 : a.id - b.id));

  const names = await nameMap(held.map((t) => t.seller_id));
  const purchases = held.length
    ? await Transaction.find({ ticket_id: { $in: held.map((t) => t.id) }, buyer_id: uid, payment_status: 'success' })
        .sort({ transaction_id: -1 }).select('ticket_id transaction_id -_id').lean()
    : [];
  const txnByTicket = new Map();
  for (const p of purchases) if (!txnByTicket.has(p.ticket_id)) txnByTicket.set(p.ticket_id, p.transaction_id); // newest first

  const tickets = held.map((t) => ({
    id: t.id,
    ticket_code: t.ticket_code,
    event_name: t.event_name,
    event_date: t.event_date,
    venue: t.venue,
    seat_no: t.seat_no,
    ticket_type: t.ticket_type,
    seller_name: names.get(t.seller_id),
    transaction_id: txnByTicket.get(t.id) || null,
  }));
  res.json({ tickets, message: tickets.length === 0 ? 'No tickets in your account yet' : undefined });
}));

// Transaction history. ?type=all|purchases|sales  &status=success|failed
router.get('/', asyncHandler(async (req, res) => {
  const uid = req.user.user_id;
  const type = req.query.type || 'all';
  const status = req.query.status;
  if (!['all', 'purchases', 'sales'].includes(type)) return res.status(400).json({ error: 'Invalid filter: type' });
  if (status && !['success', 'failed'].includes(status)) return res.status(400).json({ error: 'Invalid filter: status' });

  // Purchases include failed attempts; sales show successful sales only
  let filter;
  if (type === 'purchases') filter = { buyer_id: uid };
  else if (type === 'sales') filter = { seller_id: uid, payment_status: 'success' };
  else filter = { $or: [{ buyer_id: uid }, { seller_id: uid, payment_status: 'success' }] };
  if (status) filter = { $and: [filter, { payment_status: status }] };

  const rows = await Transaction.find(filter).sort({ transaction_id: -1 }).select(HIDE).lean();

  const tickets = await Ticket.find({ id: { $in: [...new Set(rows.map((r) => r.ticket_id))] } })
    .select('id event_name event_date venue seat_no ticket_type -_id').lean();
  const ticketById = new Map(tickets.map((t) => [t.id, t]));
  const names = await nameMap(rows.flatMap((r) => [r.buyer_id, r.seller_id]));

  const transactions = rows.map(({ buyer_id, seller_id, ...r }) => {
    const t = ticketById.get(r.ticket_id) || {};
    return {
      transaction_id: r.transaction_id,
      ticket_id: r.ticket_id,
      ticket_price: r.ticket_price,
      service_charge: r.service_charge,
      amount: r.amount,
      payment_method: r.payment_method,
      payment_status: r.payment_status,
      receipt_no: r.receipt_no,
      transaction_date: r.transaction_date,
      event_name: t.event_name,
      event_date: t.event_date,
      venue: t.venue,
      seat_no: t.seat_no,
      ticket_type: t.ticket_type,
      buyer_name: names.get(buyer_id),
      seller_name: names.get(seller_id),
      role: buyer_id === uid ? 'buyer' : 'seller',
      counterparty: buyer_id === uid ? names.get(seller_id) : names.get(buyer_id),
    };
  });
  res.json({ transactions, message: transactions.length === 0 ? 'No transaction records found' : undefined });
}));

module.exports = router;
