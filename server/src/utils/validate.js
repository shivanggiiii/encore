// Validation helpers for ticket listings

const { todayStr } = require('./dates');

function isValidDate(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const d = new Date(str + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === str;
}

const TEXT_FIELDS = {
  event_name: 'Event name',
  venue: 'Venue',
  seat_no: 'Seat number',
  ticket_type: 'Ticket type',
};

// Returns { error } or { data } with cleaned values.
// requireAll = true for creating, false for updating (only given fields are checked)
function validateTicketFields(body, { requireAll }) {
  const data = {};
  const b = body || {};

  for (const [key, label] of Object.entries(TEXT_FIELDS)) {
    if (b[key] === undefined || b[key] === null || String(b[key]).trim() === '') {
      if (requireAll) return { error: `${label} is required` };
      continue;
    }
    const v = String(b[key]).trim();
    if (v.length > 120) return { error: `${label} is too long` };
    data[key] = v;
  }

  if (b.price === undefined || b.price === null || String(b.price).trim() === '') {
    if (requireAll) return { error: 'Selling price is required' };
  } else {
    const price = Number(b.price);
    if (!isFinite(price) || price <= 0) return { error: 'Selling price must be a number greater than 0' };
    if (price > 1000000) return { error: 'Selling price is too high' };
    data.price = Math.round(price * 100) / 100;
  }

  if (b.event_date === undefined || b.event_date === null || String(b.event_date).trim() === '') {
    if (requireAll) return { error: 'Event date is required' };
  } else {
    const d = String(b.event_date).trim();
    if (!isValidDate(d)) return { error: 'Event date must be a valid date (YYYY-MM-DD)' };
    if (d < todayStr()) return { error: 'Event date cannot be in the past' };
    data.event_date = d;
  }

  return { data };
}

module.exports = { validateTicketFields };
