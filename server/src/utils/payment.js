// Simulated payment gateway. No real money moves and no card data is stored.
// Demo behaviour (documented in the README):
//   UPI:        id like name@bank. "fail@upi" is declined.
//   Card:       16 digits, expiry MM/YY, 3 digit CVV.
//               4000000000000002 = insufficient funds, 4000000000000119 = declined.
//   Net banking: always succeeds.

const BANKS = ['State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Punjab National Bank'];
const METHODS = ['upi', 'card', 'netbanking'];

function validateCardExpiry(expiry) {
  const m = /^(\d{2})\/(\d{2})$/.exec(String(expiry || '').trim());
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
}

// Returns { error } for invalid details, or { ok: true } / { ok: false, reason } for the gateway result
function processPayment(method, details) {
  const d = details || {};
  if (!METHODS.includes(method)) return { error: 'Invalid payment details: choose a payment method' };

  if (method === 'upi') {
    const id = String(d.upi_id || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{2,}@[a-z]{2,}$/.test(id)) return { error: 'Invalid payment details: enter a valid UPI ID (name@bank)' };
    if (id === 'fail@upi') return { ok: false, reason: 'Payment failed: UPI request was declined' };
    return { ok: true };
  }

  if (method === 'card') {
    const number = String(d.card_number || '').replace(/\s+/g, '');
    if (!/^\d{16}$/.test(number)) return { error: 'Invalid payment details: card number must be 16 digits' };
    if (!validateCardExpiry(d.expiry)) return { error: 'Invalid payment details: card expiry (MM/YY) is invalid or expired' };
    if (!/^\d{3}$/.test(String(d.cvv || ''))) return { error: 'Invalid payment details: CVV must be 3 digits' };
    if (!String(d.card_name || '').trim()) return { error: 'Invalid payment details: name on card is required' };
    if (number === '4000000000000002') return { ok: false, reason: 'Payment failed: insufficient funds' };
    if (number === '4000000000000119') return { ok: false, reason: 'Payment failed: card was declined by the bank' };
    return { ok: true };
  }

  // netbanking
  if (!BANKS.includes(d.bank)) return { error: 'Invalid payment details: choose your bank' };
  return { ok: true };
}

module.exports = { processPayment, BANKS, METHODS };
