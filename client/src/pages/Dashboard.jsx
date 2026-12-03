import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatPrice } from '../components/TicketCard.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const [s, setS] = useState(null);

  useEffect(() => {
    api('/transactions/summary').then(setS).catch(() => {});
  }, []);

  return (
    <div className="container page">
      <h1 className="page-title">Welcome, {user.name}</h1>
      <p className="page-sub">{user.email} · {user.phone} · {user.user_type === 'admin' ? 'Administrator' : 'Member'}</p>

      {s && (
        <div className="stats">
          <div className="stat"><small>Active listings</small><b>{s.listings.available}</b></div>
          <div className="stat"><small>Tickets sold</small><b>{s.sales.count}</b><span>{formatPrice(s.sales.total_earned)} earned</span></div>
          <div className="stat"><small>Tickets bought</small><b>{s.purchases.count}</b><span>{formatPrice(s.purchases.total_spent)} spent</span></div>
          <div className="stat"><small>Tickets in your account</small><b>{s.tickets_held}</b></div>
        </div>
      )}

      <div className="panel">
        <h2>What would you like to do?</h2>
        <div className="dash-actions">
          <Link to="/list-ticket">Sell a ticket<small>List an unused ticket for resale</small></Link>
          <Link to="/my-listings">My listings<small>Edit, cancel or track your listings</small></Link>
          <Link to="/transactions">Transactions<small>Your tickets, purchases, sales and receipts</small></Link>
          <Link to="/tickets">Browse tickets<small>Search and filter available tickets</small></Link>
          {user.user_type === 'admin' && (
            <Link to="/admin">Admin panel<small>Users, listings, transactions and system logs</small></Link>
          )}
        </div>
      </div>
    </div>
  );
}
