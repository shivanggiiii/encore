// MongoDB collections (Mongoose models). They follow the same data dictionary as before:
//   users = User Data, tickets = Ticket Master, transactions = Transaction Master, audit_logs = System logs
//
// IDs: every collection keeps a simple sequential number (user_id, tickets.id = Listing ID,
// transaction_id, log_id) so the API, receipts and the React app work exactly as before.
// The sequence comes from the "counters" collection (see nextId).
const mongoose = require('mongoose');
const { Schema } = mongoose;

const opts = { versionKey: false };

// ---- counters (sequential numbers) ----
const Counter = mongoose.model('Counter', new Schema({ _id: String, seq: { type: Number, default: 0 } }, { ...opts, collection: 'counters' }));

// Atomically gives the next number for a sequence ('users', 'tickets', 'transactions', 'audit_logs').
// The very first time a sequence is used, two simultaneous requests can both try to create its counter and
// one gets a duplicate-key error. That is harmless: the counter now exists, so we just ask again.
async function nextId(name) {
  for (let i = 1; ; i++) {
    try {
      const c = await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { upsert: true, new: true });
      return c.seq;
    } catch (err) {
      if (err.code !== 11000 || i >= 5) throw err;
    }
  }
}

// Creates a document with the next sequential number in `idField`. If two requests ever draw the same
// number at the same moment, the unique index rejects one and this simply retries with a new number.
// Other duplicate errors (for example a duplicate email) are passed on to the caller.
async function createWithId(Model, seqName, idField, data, tries = 12) {
  for (let i = 1; ; i++) {
    const id = await nextId(seqName);
    try {
      return await Model.create({ ...data, [idField]: id });
    } catch (err) {
      // Was it the number that clashed (someone else already holds it)? Then try the next number.
      const idClash = err && err.code === 11000 && (await Model.exists({ [idField]: id }));
      if (!idClash || i >= tries) throw err;
      await new Promise((r) => setTimeout(r, Math.random() * 20)); // short random pause, then try the next number
    }
  }
}

// ---- users ----
const User = mongoose.model(
  'User',
  new Schema(
    {
      user_id: { type: Number, required: true, unique: true },
      name: { type: String, required: true, trim: true },
      email: { type: String, required: true, unique: true, lowercase: true, trim: true },
      phone: { type: String, required: true },
      address: { type: String, default: null },
      password_hash: { type: String, required: true },
      user_type: { type: String, enum: ['user', 'admin'], default: 'user' },
      is_active: { type: Boolean, default: true },
    },
    { ...opts, collection: 'users', timestamps: { createdAt: 'created_at', updatedAt: false } }
  )
);

// ---- tickets (id = Listing ID) ----
// active_code holds the Ticket ID ONLY while the listing is 'available' (it is removed when sold or cancelled).
// A unique sparse index on it means a physical ticket can never have two active listings at once,
// even if two requests arrive at the same moment. (Do not set it to null: remove it with $unset.)
const ticketSchema = new Schema(
  {
    id: { type: Number, required: true, unique: true },
    ticket_code: { type: String, required: true },
    active_code: { type: String },
    seller_id: { type: Number, required: true },
    owner_id: { type: Number, required: true },
    event_name: { type: String, required: true },
    event_date: { type: String, required: true }, // YYYY-MM-DD
    venue: { type: String, required: true },
    seat_no: { type: String, required: true },
    ticket_type: { type: String, required: true },
    price: { type: Number, required: true, min: 0.01 },
    status: { type: String, enum: ['available', 'sold', 'cancelled'], default: 'available' },
  },
  { ...opts, id: false, collection: 'tickets', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
ticketSchema.index({ active_code: 1 }, { unique: true, sparse: true });
ticketSchema.index({ ticket_code: 1, id: -1 });
ticketSchema.index({ status: 1, event_date: 1 });
ticketSchema.index({ seller_id: 1 });
const Ticket = mongoose.model('Ticket', ticketSchema);

// ---- transactions ----
const transactionSchema = new Schema(
  {
    transaction_id: { type: Number, required: true, unique: true },
    ticket_id: { type: Number, required: true },
    buyer_id: { type: Number, required: true },
    seller_id: { type: Number, required: true },
    ticket_price: { type: Number, required: true },
    service_charge: { type: Number, required: true },
    amount: { type: Number, required: true }, // ticket_price + service_charge
    payment_method: { type: String, required: true },
    payment_status: { type: String, enum: ['success', 'failed'], required: true },
    receipt_no: { type: String, default: null },
    // Set to the listing's id ONLY on successful sales. The unique sparse index below makes it impossible
    // to record two successful sales of the same listing, whatever happens at the same moment.
    sold_key: { type: Number },
  },
  { ...opts, collection: 'transactions', timestamps: { createdAt: 'transaction_date', updatedAt: false } }
);
transactionSchema.index({ sold_key: 1 }, { unique: true, sparse: true });
transactionSchema.index({ buyer_id: 1 });
transactionSchema.index({ seller_id: 1 });
transactionSchema.index({ ticket_id: 1 });
const Transaction = mongoose.model('Transaction', transactionSchema);

// ---- audit logs (System logs / audit data shown to the admin) ----
const auditSchema = new Schema(
  {
    log_id: { type: Number, required: true, unique: true },
    user_id: { type: Number, default: null },
    activity: { type: String, required: true },
    action_status: { type: String, default: 'SUCCESS' },
  },
  { ...opts, collection: 'audit_logs', timestamps: { createdAt: 'timestamp', updatedAt: false } }
);
auditSchema.index({ action_status: 1 });
const AuditLog = mongoose.model('AuditLog', auditSchema);

// Hide Mongo internals in query results: use with .select(HIDE) and .lean()
const HIDE = '-_id -__v';

module.exports = { Counter, User, Ticket, Transaction, AuditLog, nextId, createWithId, HIDE, all: { Counter, User, Ticket, Transaction, AuditLog } };
