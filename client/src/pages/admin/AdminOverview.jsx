import useAdminData from './useAdminData.js';
import { formatPrice } from '../../components/TicketCard.jsx';

export default function AdminOverview() {
  const { data: s, error, loading } = useAdminData('/admin/stats');
  if (loading) return <p className="muted">Loading...</p>;
  if (error) return <p className="err">{error}</p>;
  return (
    <>
      <div className="stats">
        <div className="stat"><small>Users</small><b>{s.users.total}</b><span>{s.users.active} active · {s.users.deactivated} deactivated</span></div>
        <div className="stat"><small>Available listings</small><b>{s.listings.available}</b><span>{s.listings.sold} sold · {s.listings.cancelled} cancelled</span></div>
        <div className="stat"><small>Successful purchases</small><b>{s.transactions.successful}</b><span>{s.transactions.failed} failed {s.transactions.failed === 1 ? 'payment' : 'payments'}</span></div>
        <div className="stat"><small>Failed actions logged</small><b>{s.failed_actions}</b><span>See System logs</span></div>
      </div>
      <div className="stats three">
        <div className="stat"><small>Ticket value sold</small><b>{formatPrice(s.transactions.ticket_value)}</b></div>
        <div className="stat"><small>Service charge earned</small><b>{formatPrice(s.transactions.service_revenue)}</b></div>
        <div className="stat"><small>Total collected</small><b>{formatPrice(s.transactions.total_collected)}</b></div>
      </div>
    </>
  );
}
