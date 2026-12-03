import { useState } from 'react';
import { api } from '../../api.js';
import useAdminData from './useAdminData.js';
import { formatDate, formatPrice } from '../../components/TicketCard.jsx';

export default function AdminListings() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [applied, setApplied] = useState({ q: '', status: '' });
  const qs = new URLSearchParams(Object.entries(applied).filter(([, v]) => v)).toString();
  const { data, error, loading, reload, setError } = useAdminData(`/admin/listings${qs ? `?${qs}` : ''}`);

  async function remove(t) {
    const reason = window.prompt(`Remove listing #${t.id} (${t.event_name})? Optional reason:`, '');
    if (reason === null) return; // cancelled
    try {
      await api(`/admin/listings/${t.id}/remove`, { method: 'POST', body: { reason } });
      reload();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="panel">
      <form className="admin-filters" onSubmit={(e) => { e.preventDefault(); setApplied({ q, status }); }}>
        <input placeholder="Search event, venue, seller or Ticket ID" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="available">Available</option>
          <option value="sold">Sold</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <button type="submit">Search</button>
      </form>
      {error && <p className="err">{error}</p>}
      {loading && <p className="muted">Loading...</p>}
      {!loading && data && data.listings.length === 0 && <p className="muted">{data.message}</p>}
      {!loading && data && data.listings.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Event</th><th>Date</th><th>Seat</th><th>Price</th><th>Seller</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {data.listings.map((t) => (
                <tr key={t.id}>
                  <td>{t.id}</td>
                  <td>{t.event_name}<br /><small className="muted">{t.venue} · {t.ticket_code}</small></td>
                  <td>{formatDate(t.event_date)}</td><td>{t.seat_no}</td><td>{formatPrice(t.price)}</td>
                  <td>{t.seller_name}<br /><small className="muted">{t.seller_email}</small></td>
                  <td><span className={`status ${t.status}`}>{t.status}</span></td>
                  <td>{t.status === 'available' ? <button className="btn-sm" onClick={() => remove(t)}>Remove</button> : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
