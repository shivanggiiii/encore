import { useState } from 'react';
import { api } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import useAdminData from './useAdminData.js';

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [applied, setApplied] = useState({ q: '', status: '' });
  const qs = new URLSearchParams(Object.entries(applied).filter(([, v]) => v)).toString();
  const { data, error, loading, reload, setError } = useAdminData(`/admin/users${qs ? `?${qs}` : ''}`);

  async function toggle(u) {
    const next = !u.is_active;
    const msg = next
      ? `Reactivate ${u.name}?`
      : `Deactivate ${u.name}? Their available listings will be cancelled and they will not be able to log in.`;
    if (!window.confirm(msg)) return;
    try {
      await api(`/admin/users/${u.user_id}/status`, { method: 'PATCH', body: { is_active: next } });
      reload();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="panel">
      <form className="admin-filters" onSubmit={(e) => { e.preventDefault(); setApplied({ q, status }); }}>
        <input placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All users</option>
          <option value="active">Active</option>
          <option value="inactive">Deactivated</option>
        </select>
        <button type="submit">Search</button>
      </form>
      {error && <p className="err">{error}</p>}
      {loading && <p className="muted">Loading...</p>}
      {!loading && data && data.users.length === 0 && <p className="muted">{data.message}</p>}
      {!loading && data && data.users.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Joined</th><th>Listings</th><th>Bought</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.user_id}>
                  <td>{u.user_id}</td><td>{u.name}</td><td>{u.email}</td><td>{u.phone}</td>
                  <td>{u.user_type}</td><td>{u.created_at.slice(0, 10)}</td><td>{u.listings}</td><td>{u.purchases}</td>
                  <td><span className={`status ${u.is_active ? '' : 'cancelled'}`}>{u.is_active ? 'active' : 'deactivated'}</span></td>
                  <td>
                    {u.user_type === 'admin' || u.user_id === me.user_id ? '-' : (
                      <button className="btn-sm" onClick={() => toggle(u)}>{u.is_active ? 'Deactivate' : 'Reactivate'}</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
