import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { formatDate, formatDateTime, formatPrice } from '../components/TicketCard.jsx';

const TABS = [
  { id: 'tickets', label: 'My tickets' },
  { id: 'purchases', label: 'Purchases' },
  { id: 'sales', label: 'Sales' },
  { id: 'all', label: 'All activity' },
];
const METHOD_LABEL = { upi: 'UPI', card: 'Card', netbanking: 'Net banking' };

export default function Transactions() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('tickets');
  const [status, setStatus] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false; // ignore answers that arrive after the user switched tab
    setLoading(true);
    setError('');
    setData(null); // never show the previous tab's data in the new tab
    const path = tab === 'tickets' ? '/transactions/tickets' : `/transactions?type=${tab}${status ? `&status=${status}` : ''}`;
    api(path)
      .then((d) => !cancelled && setData(d))
      .catch((e) => {
        if (cancelled) return;
        setData(null);
        setError(e.message);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [tab, status]);

  function resell(t) {
    navigate('/list-ticket', {
      state: {
        prefill: {
          event_name: t.event_name,
          ticket_code: t.ticket_code,
          venue: t.venue,
          seat_no: t.seat_no,
          ticket_type: t.ticket_type,
          event_date: t.event_date,
        },
      },
    });
  }

  const list = data ? (tab === 'tickets' ? data.tickets : data.transactions) || [] : null;

  return (
    <div className="container page">
      <h1 className="page-title">Transactions</h1>
      <p className="page-sub">Your tickets, purchases and sales in one place.</p>

      <div className="panel">
        <div className="section-head">
          <div className="tabs" style={{ margin: 0 }}>
            {TABS.map((t) => (
              <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => { setTab(t.id); setStatus(''); }}>
                {t.label}
              </button>
            ))}
          </div>
          {tab !== 'tickets' && tab !== 'sales' && (
            <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 170 }}>
              <option value="">All statuses</option>
              <option value="success">Successful</option>
              <option value="failed">Failed</option>
            </select>
          )}
        </div>

        {error && <p className="err">{error}</p>}
        {loading && <p className="muted">Loading...</p>}
        {!loading && data && list && list.length === 0 && (
          <p className="muted">
            {data.message || 'Nothing to show'}.{' '}
            {tab === 'tickets' && <Link to="/tickets">Browse tickets</Link>}
          </p>
        )}

        {!loading && list && list.length > 0 && tab === 'tickets' && (
          <div className="grid-cards">
            {list.map((t) => (
              <div key={t.id} className="digital-ticket" style={{ marginTop: 0 }}>
                <small className="muted">EVENT</small>
                <h3>{t.event_name}</h3>
                <div className="dt-grid">
                  <div><small className="muted">DATE</small><b>{formatDate(t.event_date)}</b></div>
                  <div><small className="muted">VENUE</small><b>{t.venue}</b></div>
                  <div><small className="muted">SEAT</small><b>{t.seat_no}</b></div>
                  <div><small className="muted">TYPE</small><b>{t.ticket_type}</b></div>
                  <div><small className="muted">TICKET ID</small><b>{t.ticket_code}</b></div>
                  <div><small className="muted">BOUGHT FROM</small><b>{t.seller_name}</b></div>
                </div>
                <div className="row-actions" style={{ marginTop: '1rem' }}>
                  {t.transaction_id && <Link to={`/receipt/${t.transaction_id}`} className="btn btn-sm">Receipt</Link>}
                  <button className="btn-sm" onClick={() => resell(t)}>Resell</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && list && list.length > 0 && tab !== 'tickets' && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Txn</th><th>Date</th><th>Event</th><th>{tab === 'sales' ? 'Buyer' : tab === 'purchases' ? 'Seller' : 'With'}</th>
                  <th>Type</th><th>Amount</th><th>Method</th><th>Status</th><th></th>
                </tr>
              </thead>
              <tbody>
                {list.map((t) => (
                  <tr key={t.transaction_id}>
                    <td>{t.transaction_id}</td>
                    <td>{formatDateTime(t.transaction_date)}</td>
                    <td>{t.event_name}<br /><small className="muted">{formatDate(t.event_date)} · Seat {t.seat_no}</small></td>
                    <td>{t.counterparty}</td>
                    <td>{t.role === 'buyer' ? 'Purchase' : 'Sale'}</td>
                    <td>
                      {t.role === 'seller' ? (
                        <>+{formatPrice(t.ticket_price)}</>
                      ) : t.payment_status === 'failed' ? (
                        <span className="muted">{formatPrice(t.amount)}<br /><small>not charged</small></span>
                      ) : (
                        <>-{formatPrice(t.amount)}</>
                      )}
                    </td>
                    <td>{METHOD_LABEL[t.payment_method] || t.payment_method}</td>
                    <td><span className={`status ${t.payment_status === 'failed' ? 'cancelled' : ''}`}>{t.payment_status}</span></td>
                    <td><Link to={`/receipt/${t.transaction_id}`} className="btn btn-sm">{t.payment_status === 'success' ? 'Receipt' : 'Details'}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
