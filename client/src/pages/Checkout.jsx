import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { formatDate, formatPrice } from '../components/TicketCard.jsx';

const METHODS = [
  { id: 'upi', label: 'UPI' },
  { id: 'card', label: 'Card' },
  { id: 'netbanking', label: 'Net banking' },
];

export default function Checkout() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [quote, setQuote] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [method, setMethod] = useState('upi');
  const [d, setD] = useState({ upi_id: '', card_number: '', expiry: '', cvv: '', card_name: '', bank: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/purchases/quote/${id}`)
      .then(setQuote)
      .catch((e) => setLoadError(e.message));
  }, [id]);

  const onChange = (e) => setD({ ...d, [e.target.name]: e.target.value });

  async function pay(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api('/purchases', {
        method: 'POST',
        body: { listing_id: Number(id), payment_method: method, payment_details: d },
      });
      navigate(`/receipt/${res.transaction_id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    try {
      await api('/purchases/cancel', { method: 'POST', body: { listing_id: Number(id) } });
    } catch {
      /* ignore */
    }
    navigate(`/tickets/${id}`);
  }

  if (loadError) {
    return (
      <div className="container page">
        <p className="err">{loadError}</p>
        <Link to="/tickets">Back to search</Link>
      </div>
    );
  }
  if (!quote) return <div className="container page"><p className="muted">Loading...</p></div>;

  const { ticket: t, bill, banks } = quote;

  return (
    <div className="container page">
      <h1 className="page-title">Checkout</h1>
      <p className="page-sub">Review your order and pay to get the ticket in your account.</p>
      <div className="panel panel-split">
        <form className="left" onSubmit={pay}>
          <h2>Payment method</h2>
          <div className="tabs">
            {METHODS.map((m) => (
              <button type="button" key={m.id} className={method === m.id ? 'active' : ''} onClick={() => { setMethod(m.id); setError(''); }}>
                {m.label}
              </button>
            ))}
          </div>

          {method === 'upi' && (
            <>
              <label>UPI ID</label>
              <input name="upi_id" value={d.upi_id} onChange={onChange} placeholder="name@bank" />
            </>
          )}
          {method === 'card' && (
            <>
              <label>Card number</label>
              <input name="card_number" value={d.card_number} onChange={onChange} placeholder="1234 5678 9012 3456" inputMode="numeric" />
              <label>Name on card</label>
              <input name="card_name" value={d.card_name} onChange={onChange} />
              <div className="two">
                <div><label>Expiry (MM/YY)</label><input name="expiry" value={d.expiry} onChange={onChange} placeholder="08/29" /></div>
                <div><label>CVV</label><input name="cvv" type="password" value={d.cvv} onChange={onChange} placeholder="123" inputMode="numeric" /></div>
              </div>
            </>
          )}
          {method === 'netbanking' && (
            <>
              <label>Select your bank</label>
              <select name="bank" value={d.bank} onChange={onChange}>
                <option value="">Choose bank</option>
                {banks.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </>
          )}

          {error && <p className="err" style={{ marginTop: '1rem' }}>{error}</p>}
          <button type="submit" disabled={busy}>{busy ? 'Processing payment...' : `Pay ${formatPrice(bill.total_amount)}`}</button>
          <button type="button" style={{ marginTop: '0.6rem' }} onClick={cancel} disabled={busy}>Cancel</button>

          <p className="muted note">
            This is a simulated payment: no real money is used and card details are never saved. For demos: UPI
            <b> fail@upi</b>, card <b>4000 0000 0000 0002</b> (insufficient funds) or <b>4000 0000 0000 0119</b> (declined) show a failed payment.
          </p>
        </form>

        <div className="right">
          <h2>Order summary</h2>
          <h3 style={{ marginTop: '1rem' }}>{t.event_name}</h3>
          <p className="muted">{t.ticket_type} · Seat {t.seat_no}<br />{t.venue}<br />{formatDate(t.event_date)}<br />Sold by {t.seller_name}</p>
          <div className="detail-list">
            <div><span className="k">Ticket price</span><b>{formatPrice(bill.ticket_price)}</b></div>
            <div><span className="k">Service charge ({bill.service_charge_percent}%)</span><b>{formatPrice(bill.service_charge)}</b></div>
            <div><span className="k">Total</span><b className="big-price" style={{ fontSize: '1.5rem' }}>{formatPrice(bill.total_amount)}</b></div>
          </div>
        </div>
      </div>
    </div>
  );
}
