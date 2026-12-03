import { useState } from 'react';
import AdminOverview from './AdminOverview.jsx';
import AdminUsers from './AdminUsers.jsx';
import AdminListings from './AdminListings.jsx';
import AdminTransactions from './AdminTransactions.jsx';
import AdminLogs from './AdminLogs.jsx';

const TABS = [
  { id: 'overview', label: 'Overview', C: AdminOverview },
  { id: 'users', label: 'Users', C: AdminUsers },
  { id: 'listings', label: 'Listings', C: AdminListings },
  { id: 'transactions', label: 'Transactions', C: AdminTransactions },
  { id: 'logs', label: 'System logs', C: AdminLogs },
];

export default function AdminPanel() {
  const [tab, setTab] = useState('overview');
  const Active = TABS.find((t) => t.id === tab).C;
  return (
    <div className="container page">
      <h1 className="page-title">Admin panel</h1>
      <p className="page-sub">Manage users and listings, and review transactions and system activity.</p>
      <div className="tabs" style={{ marginBottom: '1.2rem', flexWrap: 'wrap' }}>
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <Active />
    </div>
  );
}
