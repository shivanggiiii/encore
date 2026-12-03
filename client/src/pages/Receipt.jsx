import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { formatDate, formatDateTime, formatPrice } from '../components/TicketCard.jsx';

const METHOD_LABEL = { upi: 'UPI', card: 'Card', netbanking: 'Net banking' };

export default function Receipt() {
  const { id } = useParams();
  const [t, setT] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/purchases/${id}`)
      .then((d) => setT(d.transaction))
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) return <div className="container page"><p className="err">{error}</p></div>;
  if (!t) return <div className="container page"><p className="muted">Loading...</p></div>;

  const ok = t.payment_status === 'success';

  return (
    <div className="container page">
      <h1 className="page-title">{ok ? 'Payment successful' : 'Payment failed'}</h1>
      <p className="page-sub">
        {ok ? 'The ticket has been transferred to your account. Keep this receipt for your records.' : 'No ticket was transferred and the ticket is still available.'}
      </p>

      <div className="panel panel-split">
        <div className="left">
          <h2>Receipt</h2>
          <div className="detail-list">
            <div><span className="k">Receipt no.</span><b>{t.receipt_no || '-'}</b></div>
            <div><span className="k">Transaction ID</span><b>{t.transaction_id}</b></div>
            <div><span className="k">Date</span><b>{formatDateTime(t.transaction_date)}</b></div>
            <div><span className="k">Payment method</span><b>{METHOD_LABEL[t.payment_method] || t.payment_method}</b></div>
            <div><span className="k">Payment status</span><span className={`status ${ok ? '' : 'cancelled'}`}>{t.payment_status}</span></div>
            <div><span className="k">Ticket price</span><b>{formatPrice(t.ticket_price)}</b></div>
            <div><span className="k">Service charge</span><b>{formatPrice(t.service_charge)}</b></div>
            <div><span className="k">Total paid</span><b className="big-price" style={{ fontSize: '1.5rem' }}>{formatPrice(t.amount)}</b></div>
          </div>
          <div className="row-actions no-print">
            <button className="btn-primary" onClick={() => window.print()}>Print / save as PDF</button>
            <Link to="/tickets" className="btn">Browse more</Link>
          </div>
        </div>

        <div className="right">
          <h2>{ok ? 'Your digital ticket' : 'Ticket'}</h2>
          <div className="digital-ticket">
            <small className="muted">EVENT</small>
            <h3>{t.event_name}</h3>
            <div className="dt-grid">
              <div><small className="muted">DATE</small><b>{formatDate(t.event_date)}</b></div>
              <div><small className="muted">VENUE</small><b>{t.venue}</b></div>
              <div><small className="muted">SEAT</small><b>{t.seat_no}</b></div>
              <div><small className="muted">TYPE</small><b>{t.ticket_type}</b></div>
              <div><small className="muted">TICKET ID</small><b>{t.ticket_code || (ok ? 'Held by current owner' : '-')}</b></div>
              <div><small className="muted">HOLDER</small><b>{t.buyer_name}</b></div>
            </div>
          </div>
          <p className="muted" style={{ marginTop: '1rem' }}>Seller: {t.seller_name}</p>
        </div>
      </div>
    </div>
  );
}
