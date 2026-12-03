const express = require('express');
const { User, Ticket, Transaction, createWithId, HIDE } = require('../models');
const { authenticate } = require('../middleware/auth');
const { processPayment, BANKS } = require('../utils/payment');
const { logAction } = require('../utils/logger');
const { todayStr } = require('../utils/dates');
const { nameMap, parseId } = require('../utils/lookup');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(authenticate);

const round2 = (n) => Math.round(n * 100) / 100;

function computeBill(price) {
  const percent = Number(process.env.SERVICE_CHARGE_PERCENT || 2);
  const service_charge = round2((price * percent) / 100);
  return { ticket_price: price, service_charge_percent: percent, service_charge, total_amount: round2(price + service_charge) };
}

// Validate purchase (DFD 0.2.3): returns { error: {status, message} } or { ticket }
async function checkPurchasable(rawListingId, buyerId) {
  const id = parseId(rawListingId);
  const t = id ? await Ticket.findOne({ id }).lean() : null;
  if (!t) return { error: { status: 404, message: 'Listing not found' } };
  if (t.seller_id === buyerId || t.owner_id === buyerId) {
    return { error: { status: 400, message: 'You cannot buy your own ticket' } };
  }
  if (t.status !== 'available' || t.event_date < todayStr()) {
    return { error: { status: 409, message: 'Ticket unavailable: it has been sold, cancelled or the event has passed' } };
  }
  return { ticket: t };
}

// Bill shown on the checkout page
router.get('/quote/:listingId', asyncHandler(async (req, res) => {
  const { error, ticket } = await checkPurchasable(req.params.listingId, req.user.user_id);
  if (error) return res.status(error.status).json({ error: error.message });
  const names = await nameMap([ticket.seller_id]);
  res.json({
    ticket: {
      id: ticket.id,
      event_name: ticket.event_name,
      event_date: ticket.event_date,
      venue: ticket.venue,
      seat_no: ticket.seat_no,
      ticket_type: ticket.ticket_type,
      seller_name: names.get(ticket.seller_id),
    },
    bill: computeBill(ticket.price),
    banks: BANKS,
  });
}));

// 2.3 Purchase + 3 Payment + 4 Transfer
//
// MongoDB version of the old "one database transaction". The order of the steps guarantees that a ticket is
// never sold twice and a buyer is never charged for a ticket they do not get:
//   1. validate  2. take the payment (simulated)
//   3. save the SUCCESS transaction. It carries sold_key = the listing id, and a unique index on sold_key lets
//      only ONE buyer's transaction in. The loser is told the ticket is gone and is not charged.
//   4. move the ticket to the winner (only if it is still 'available'). If that cannot happen, step 3 is undone.
router.post('/', asyncHandler(async (req, res) => {
  const { listing_id, payment_method, payment_details } = req.body || {};
  if (!listing_id || !payment_method) {
    return res.status(400).json({ error: 'Listing ID and payment method are required' });
  }
  const buyerId = req.user.user_id;

  const fail = async (status, message, transactionId) => {
    const detail = transactionId ? ` (transaction ${transactionId})` : '';
    await logAction(buyerId, `Purchase failed for listing ${listing_id}: ${message}${detail}`, 'FAILED');
    return res.status(status).json({ error: message, transaction_id: transactionId });
  };
  const GONE = 'Ticket unavailable: someone else bought it first. You were not charged';

  const { error, ticket } = await checkPurchasable(listing_id, buyerId);
  if (error) return fail(error.status, error.message);

  const bill = computeBill(ticket.price);
  const result = processPayment(payment_method, payment_details);
  if (result.error) return fail(400, result.error);

  const txnData = {
    ticket_id: ticket.id,
    buyer_id: buyerId,
    seller_id: ticket.seller_id,
    ticket_price: bill.ticket_price,
    service_charge: bill.service_charge,
    amount: bill.total_amount,
    payment_method,
  };

  if (!result.ok) {
    // Payment failed: keep a record, ticket stays available
    const failed = await createWithId(Transaction, 'transactions', 'transaction_id', { ...txnData, payment_status: 'failed', receipt_no: null });
    return fail(402, result.reason, failed.transaction_id);
  }

  // Step 3: the unique sold_key decides who wins when two buyers pay at the same moment
  let txn;
  try {
    txn = await createWithId(Transaction, 'transactions', 'transaction_id', { ...txnData, payment_status: 'success', receipt_no: null, sold_key: ticket.id });
  } catch (err) {
    if (err.code === 11000) return fail(409, GONE);
    throw err;
  }
  const undo = () => Transaction.deleteOne({ transaction_id: txn.transaction_id }).catch((e) => console.error('Could not undo transaction', txn.transaction_id, e.message));

  // Step 4: transfer. Only works if the listing is still available and still owned by the seller
  // (for example the seller may have cancelled it a moment ago).
  let moved;
  try {
    moved = await Ticket.findOneAndUpdate(
      { id: ticket.id, status: 'available', owner_id: ticket.owner_id },
      { $set: { status: 'sold', owner_id: buyerId }, $unset: { active_code: 1 } },
      { new: true }
    );
  } catch (err) {
    await undo();
    throw err;
  }
  if (!moved) {
    await undo();
    return fail(409, GONE);
  }

  const receiptNo = `RCPT-${todayStr().replace(/-/g, '')}-${String(txn.transaction_id).padStart(6, '0')}`;
  try {
    await Transaction.updateOne({ transaction_id: txn.transaction_id }, { $set: { receipt_no: receiptNo } });
  } catch (err) {
    // Could not finish: give the ticket back so nothing is lost
    await Ticket.updateOne({ id: ticket.id }, { $set: { status: 'available', owner_id: ticket.owner_id, active_code: ticket.ticket_code } }).catch(() => {});
    await undo();
    throw err;
  }

  await logAction(buyerId, `Ticket purchased: listing ${ticket.id}, transaction ${txn.transaction_id}, amount ${bill.total_amount}`);
  await logAction(ticket.seller_id, `Ticket sold: listing ${ticket.id}, transaction ${txn.transaction_id}`);
  res.status(201).json({
    message: 'Purchase confirmed. The ticket is now in your account',
    transaction_id: txn.transaction_id,
    receipt_no: receiptNo,
    payment_status: 'success',
    amount: bill.total_amount,
  });
}));

// Buyer closes checkout without paying (spec error case: transaction cancelled)
router.post('/cancel', asyncHandler(async (req, res) => {
  await logAction(req.user.user_id, `Purchase cancelled by buyer (listing ${req.body && req.body.listing_id})`, 'CANCELLED');
  res.json({ message: 'Transaction cancelled' });
}));

// Receipt + digital ticket. Buyer, seller or admin only.
router.get('/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const x = id ? await Transaction.findOne({ transaction_id: id }).select(HIDE).lean() : null;
  if (!x) return res.status(404).json({ error: 'No transaction records found' });

  const uid = req.user.user_id;
  if (x.buyer_id !== uid && x.seller_id !== uid && req.user.user_type !== 'admin') {
    return res.status(403).json({ error: 'You cannot view this transaction' });
  }

  const t = await Ticket.findOne({ id: x.ticket_id }).lean();
  const names = await nameMap([x.buyer_id, x.seller_id]);
  const buyer = await User.findOne({ user_id: x.buyer_id }).select('email -_id').lean();

  // The original Ticket ID (digital ticket) is shown only to the buyer who owns the ticket RIGHT NOW:
  // if they resold it, the newest listing of this physical ticket belongs to someone else and it is hidden.
  let digital = false;
  if (x.buyer_id === uid && x.payment_status === 'success') {
    const newest = await Ticket.findOne({ ticket_code: t.ticket_code }).sort({ id: -1 }).select('owner_id -_id').lean();
    digital = !!newest && newest.owner_id === uid;
  }

  const { sold_key, ...receipt } = x; // sold_key is internal
  res.json({
    transaction: {
      ...receipt,
      event_name: t.event_name,
      event_date: t.event_date,
      venue: t.venue,
      seat_no: t.seat_no,
      ticket_type: t.ticket_type,
      buyer_name: names.get(x.buyer_id),
      buyer_email: buyer ? buyer.email : undefined,
      seller_name: names.get(x.seller_id),
      ...(digital ? { ticket_code: t.ticket_code } : {}),
    },
  });
}));

module.exports = router;
