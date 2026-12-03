import { useState } from 'react';
import useAdminData from './useAdminData.js';
import { formatDateTime } from '../../components/TicketCard.jsx';

export default function AdminLogs() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [applied, setApplied] = useState({ q: '', status: '' });
  const [page, setPage] = useState(1);
  const p = new URLSearchParams(Object.entries({ ...applied, page }).filter(([, v]) => v)).toString();
  const { data, error, loading } = useAdminData(`/admin/logs?${p}`);

  return (
    <div className="panel">
      <form className="admin-filters" onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied({ q, status }); }}>
        <input placeholder="Search activity or user" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All results</option>
          <option value="SUCCESS">Success</option>
          <option value="FAILED">Failed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <button type="submit">Search</button>
      </form>
      {error && <p className="err">{error}</p>}
      {loading && <p className="muted">Loading...</p>}
      {!loading && data && data.logs.length === 0 && <p className="muted">{data.message}</p>}
      {!loading && data && data.logs.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Log</th><th>Time</th><th>User</th><th>Activity</th><th>Result</th></tr></thead>
              <tbody>
                {data.logs.map((l) => (
                  <tr key={l.log_id}>
                    <td>{l.log_id}</td><td>{formatDateTime(l.timestamp)}</td><td>{l.user_name || '-'}</td><td>{l.activity}</td>
                    <td><span className={`status ${l.action_status === 'SUCCESS' ? '' : 'cancelled'}`}>{l.action_status.toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ marginTop: '1rem', display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <button className="btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span className="muted">Page {data.page} of {data.pages} · {data.total} entries</span>
            <button className="btn-sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
          </p>
        </>
      )}
    </div>
  );
}
