const express = require('express');
const { Ticket, Transaction, createWithId, HIDE } = require('../models');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { validateTicketFields } = require('../utils/validate');
const { logAction } = require('../utils/logger');
const { todayStr } = require('../utils/dates');
const { nameMap, escapeRegex, parseId } = require('../utils/lookup');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

// Fields never sent to the browser (active_code is an internal helper for the "one active listing" rule)
// (Also removes Mongo's internal _id and __v where a query could not exclude them itself.)
const clean = ({ active_code, _id, __v, ...rest }) => rest;

// 2.1 List Ticket for Resale
router.post('/', authenticate, asyncHandler(async (req, res) => {
  const { ticket_code } = req.body || {};
  if (!ticket_code || String(ticket_code).trim() === '') {
    return res.status(400).json({ error: 'Ticket ID is required' });
  }
  const code = String(ticket_code).trim();
  if (code.length > 60) return res.status(400).json({ error: 'Invalid ticket ID' });

  const { error, data } = validateTicketFields(req.body, { requireAll: true });
  if (error) return res.status(400).json({ error });

  const alreadyListed = async () => {
    await logAction(req.user.user_id, `Listing failed: ticket ${code} already listed`, 'FAILED');
    return res.status(409).json({ error: 'This ticket is already listed' });
  };

  // Latest record for this physical ticket (if it was listed before)
  const latest = await Ticket.findOne({ ticket_code: code }).sort({ id: -1 }).lean();
  if (latest) {
    if (latest.status === 'available') return alreadyListed();
    // sold or cancelled earlier: only the current owner may list it again
    if (latest.owner_id !== req.user.user_id) {
      await logAction(req.user.user_id, `Listing failed: ownership mismatch for ticket ${code}`, 'FAILED');
      return res.status(403).json({ error: 'Ownership mismatch: you do not own this ticket' });
    }
  }

  let ticket;
  try {
    ticket = await createWithId(Ticket, 'tickets', 'id', {
      ticket_code: code,
      active_code: code, // removed again when the listing is sold or cancelled
      seller_id: req.user.user_id,
      owner_id: req.user.user_id,
      event_name: data.event_name,
      event_date: data.event_date,
      venue: data.venue,
      seat_no: data.seat_no,
      ticket_type: data.ticket_type,
      price: data.price,
    });
  } catch (err) {
    // Two requests listing the same ticket at the same moment: the unique index lets only one through
    if (err.code === 11000) return alreadyListed();
    throw err;
  }

  await logAction(req.user.user_id, `Ticket listed (listing ${ticket.id}, ticket ${code})`);
  res.status(201).json({
    message: 'Ticket listed successfully',
    listing_id: ticket.id,
  });
}));

// 5. My listings (all statuses). Optional ?status=available|sold|cancelled
router.get('/mine', authenticate, asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = { seller_id: req.user.user_id };
  if (status && ['available', 'sold', 'cancelled'].includes(status)) filter.status = status;

  const listings = await Ticket.find(filter).sort({ id: -1 }).select(HIDE).lean();

  // Attach the transaction_id of the successful sale (so the seller can open the receipt)
  const sold = listings.filter((t) => t.status === 'sold').map((t) => t.id);
  const sales = sold.length
    ? await Transaction.find({ ticket_id: { $in: sold }, payment_status: 'success' }).sort({ transaction_id: 1 }).select('ticket_id transaction_id -_id').lean()
    : [];
  const txnByTicket = new Map();
  for (const s of sales) if (!txnByTicket.has(s.ticket_id)) txnByTicket.set(s.ticket_id, s.transaction_id);

  res.json({ listings: listings.map((t) => ({ ...clean(t), transaction_id: txnByTicket.get(t.id) || null })) });
}));

// 2.2 Search and Filter Tickets (available tickets for upcoming events only)
// Query: q (keyword), event, venue, date, type, min_price, max_price, sort, page, limit
router.get('/search', optionalAuth, asyncHandler(async (req, res) => {
  const { q, event, venue, date, type, min_price, max_price, sort } = req.query;
  const uid = req.user ? req.user.user_id : 0; // 0 = visitor not logged in
  const filter = { status: 'available', event_date: { $gte: todayStr() } };
  const and = [];

  if (date !== undefined && date !== '') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date + 'T00:00:00Z').getTime())) {
      return res.status(400).json({ error: 'Invalid search criteria: date must be YYYY-MM-DD' });
    }
    and.push({ event_date: date });
  }

  let min = null;
  let max = null;
  if (min_price !== undefined && min_price !== '') {
    min = Number(min_price);
    if (!isFinite(min) || min < 0) return res.status(400).json({ error: 'Invalid search criteria: minimum price' });
  }
  if (max_price !== undefined && max_price !== '') {
    max = Number(max_price);
    if (!isFinite(max) || max < 0) return res.status(400).json({ error: 'Invalid search criteria: maximum price' });
  }
  if (min !== null && max !== null && min > max) {
    return res.status(400).json({ error: 'Invalid search criteria: minimum price is greater than maximum price' });
  }
  if (min !== null || max !== null) {
    const range = {};
    if (min !== null) range.$gte = min;
    if (max !== null) range.$lte = max;
    and.push({ price: range });
  }

  const has = (v) => typeof v === 'string' && v.trim() !== '';
  if (has(q)) {
    const rx = new RegExp(escapeRegex(q), 'i');
    and.push({ $or: [{ event_name: rx }, { venue: rx }] });
  }
  if (has(event)) and.push({ event_name: new RegExp(escapeRegex(event), 'i') });
  if (has(venue)) and.push({ venue: new RegExp(escapeRegex(venue), 'i') });
  if (has(type)) and.push({ ticket_type: new RegExp(`^${escapeRegex(type)}$`, 'i') });
  if (and.length) filter.$and = and;

  const sortBy =
    { price_asc: { price: 1, id: 1 }, price_desc: { price: -1, id: 1 }, date_asc: { event_date: 1, id: 1 }, newest: { id: -1 } }[sort] ||
    { event_date: 1, id: 1 };

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 50);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

  const total = await Ticket.countDocuments(filter);
  const rows = await Ticket.find(filter)
    .sort(sortBy)
    .skip((page - 1) * limit)
    .limit(limit)
    .select('id event_name event_date venue seat_no ticket_type price status seller_id -_id')
    .lean();

  const names = await nameMap(rows.map((r) => r.seller_id));
  res.json({
    tickets: rows.map(({ seller_id, ...r }) => ({ ...r, seller_name: names.get(seller_id), is_own: seller_id === uid })),
    total,
    page,
    pages: Math.max(Math.ceil(total / limit), 1),
    message: total === 0 ? 'No tickets found' : undefined,
  });
}));

// Single listing (details page / edit form)
router.get('/:id', optionalAuth, asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const t = id ? await Ticket.findOne({ id }).select(HIDE).lean() : null;
  if (!t) return res.status(404).json({ error: 'Listing not found' });

  const names = await nameMap([t.seller_id]);
  const uid = req.user ? req.user.user_id : 0;
  const isOwn = t.seller_id === uid;
  const privileged = isOwn || t.owner_id === uid || (req.user && req.user.user_type === 'admin');
  const out = { ...clean(t), seller_name: names.get(t.seller_id) };
  if (!privileged) {
    // Keep the original ticket ID private until the ticket is bought
    delete out.ticket_code;
    delete out.owner_id;
    delete out.seller_id;
  }
  res.json({ listing: { ...out, is_own: isOwn } });
}));

// Helper: loads a listing the current user may change (sends the error reply itself and returns null if not allowed)
async function loadEditable(req, res) {
  const id = parseId(req.params.id);
  const t = id ? await Ticket.findOne({ id }).lean() : null;
  if (!t) {
    res.status(404).json({ error: 'Listing not found' });
    return null;
  }
  if (t.seller_id !== req.user.user_id) {
    res.status(403).json({ error: 'You can only change your own listings' });
    return null;
  }
  if (t.status !== 'available') {
    res.status(400).json({ error: `This listing is ${t.status} and cannot be changed` });
    return null;
  }
  return t;
}

// Update listing (price / details). Ticket ID cannot be changed.
router.put('/:id', authenticate, asyncHandler(async (req, res) => {
  const t = await loadEditable(req, res);
  if (!t) return;

  const { error, data } = validateTicketFields(req.body, { requireAll: false });
  if (error) return res.status(400).json({ error });
  if (Object.keys(data).length === 0) return res.status(400).json({ error: 'No changes provided' });

  // The status check is part of the update itself, so a listing sold a moment ago cannot be edited
  const updated = await Ticket.findOneAndUpdate(
    { id: t.id, seller_id: req.user.user_id, status: 'available' },
    { $set: data },
    { new: true }
  ).lean();
  if (!updated) return res.status(400).json({ error: 'This listing is no longer available and cannot be changed' });

  await logAction(req.user.user_id, `Listing ${t.id} updated`);
  res.json({ message: 'Ticket details updated', listing: clean(updated) });
}));

// Cancel listing (kept in the database as status = cancelled)
router.post('/:id/cancel', authenticate, asyncHandler(async (req, res) => {
  const t = await loadEditable(req, res);
  if (!t) return;
  const done = await Ticket.findOneAndUpdate(
    { id: t.id, seller_id: req.user.user_id, status: 'available' },
    { $set: { status: 'cancelled' }, $unset: { active_code: 1 } } // frees the Ticket ID so it can be listed again
  );
  if (!done) return res.status(400).json({ error: 'This listing is no longer available and cannot be changed' });
  await logAction(req.user.user_id, `Listing ${t.id} cancelled`);
  res.json({ message: 'Listing cancelled' });
}));

module.exports = router;
