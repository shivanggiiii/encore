import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { formatDate, formatPrice } from '../components/TicketCard.jsx';

export default function MyListings() {
  const [listings, setListings] = useState([]);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  function load() {
    setLoading(true);
    api(`/tickets/mine${filter ? `?status=${filter}` : ''}`)
      .then((d) => setListings(d.listings))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }
  useEffect(load, [filter]);

  async function cancel(id) {
    if (!window.confirm('Cancel this listing?')) return;
    try {
      await api(`/tickets/${id}/cancel`, { method: 'POST' });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="container page">
      <h1 className="page-title">My listings</h1>
      <p className="page-sub">Manage the tickets you have listed for resale.</p>
      <div className="panel">
        <div className="section-head">
          <Link to="/list-ticket" className="btn btn-primary btn-sm">+ List a new ticket</Link>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: 180 }}>
            <option value="">All statuses</option>
            <option value="available">Available</option>
            <option value="sold">Sold</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        {error && <p className="err">{error}</p>}
        {loading ? (
          <p className="muted">Loading...</p>
        ) : listings.length === 0 ? (
          <p className="muted">No listings found.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>ID</th><th>Event</th><th>Date</th><th>Seat</th><th>Type</th><th>Price</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {listings.map((t) => (
                  <tr key={t.id}>
                    <td>{t.id}</td>
                    <td>{t.event_name}<br /><small className="muted">{t.venue} · {t.ticket_code}</small></td>
                    <td>{formatDate(t.event_date)}</td>
                    <td>{t.seat_no}</td>
                    <td>{t.ticket_type}</td>
                    <td>{formatPrice(t.price)}</td>
                    <td><span className={`status ${t.status}`}>{t.status}</span></td>
                    <td>
                      {t.status === 'available' ? (
                        <div className="row-actions">
                          <Link to={`/listings/${t.id}/edit`} className="btn btn-sm">Edit</Link>
                          <button className="btn-sm" onClick={() => cancel(t.id)}>Cancel</button>
                        </div>
                      ) : t.status === 'sold' && t.transaction_id ? (
                        <Link to={`/receipt/${t.transaction_id}`} className="btn btn-sm">Receipt</Link>
                      ) : '-'}
                    </td>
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
