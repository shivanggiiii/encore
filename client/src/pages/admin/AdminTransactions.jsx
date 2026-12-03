import { useState } from 'react';
import { Link } from 'react-router-dom';
import useAdminData from './useAdminData.js';
import { formatDateTime, formatPrice } from '../../components/TicketCard.jsx';

export default function AdminTransactions() {
  const [status, setStatus] = useState('');
  const { data, error, loading } = useAdminData(`/admin/transactions${status ? `?status=${status}` : ''}`);
  return (
    <div className="panel">
      <div className="admin-filters">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="success">Successful</option>
          <option value="failed">Failed</option>
        </select>
      </div>
      {error && <p className="err">{error}</p>}
      {loading && <p className="muted">Loading...</p>}
      {!loading && data && data.transactions.length === 0 && <p className="muted">{data.message}</p>}
      {!loading && data && data.transactions.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Txn</th><th>Date</th><th>Event</th><th>Buyer</th><th>Seller</th><th>Ticket</th><th>Charge</th><th>Total</th><th>Method</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {data.transactions.map((t) => (
                <tr key={t.transaction_id}>
                  <td>{t.transaction_id}</td><td>{formatDateTime(t.transaction_date)}</td><td>{t.event_name}</td>
                  <td>{t.buyer_name}</td><td>{t.seller_name}</td>
                  <td>{formatPrice(t.ticket_price)}</td><td>{formatPrice(t.service_charge)}</td><td>{formatPrice(t.amount)}</td>
                  <td>{t.payment_method}</td>
                  <td><span className={`status ${t.payment_status === 'failed' ? 'cancelled' : ''}`}>{t.payment_status}</span></td>
                  <td><Link to={`/receipt/${t.transaction_id}`} className="btn btn-sm">View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
