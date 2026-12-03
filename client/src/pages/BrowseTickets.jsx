import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { TICKET_TYPES } from '../components/TicketForm.jsx';
import TicketCard from '../components/TicketCard.jsx';

const EMPTY = { q: '', event: '', venue: '', date: '', type: '', min_price: '', max_price: '', sort: 'date_asc' };

export default function BrowseTickets() {
  const [params] = useSearchParams();
  const fromUrl = { ...EMPTY, q: params.get('q') || '', type: params.get('type') || '' };
  const [form, setForm] = useState(fromUrl);
  const [applied, setApplied] = useState(fromUrl); // filters currently used for the search
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // navbar / home page searches change the URL: pick those up
  const urlQ = params.get('q') || '';
  const urlType = params.get('type') || '';
  useEffect(() => {
    const next = { ...EMPTY, q: urlQ, type: urlType };
    setForm(next);
    setApplied(next);
    setPage(1);
  }, [urlQ, urlType]);

  useEffect(() => {
    const p = new URLSearchParams();
    Object.entries(applied).forEach(([k, v]) => v !== '' && p.set(k, v));
    p.set('page', page);
    setLoading(true);
    setError('');
    api(`/tickets/search?${p.toString()}`)
      .then(setResult)
      .catch((e) => {
        setResult(null);
        setError(e.message);
      })
      .finally(() => setLoading(false));
  }, [applied, page]);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  function onSearch(e) {
    e.preventDefault();
    setPage(1);
    setApplied(form);
  }

  function onReset() {
    setForm(EMPTY);
    setPage(1);
    setApplied(EMPTY);
  }

  return (
    <div className="container page">
      <h1 className="page-title">Browse tickets</h1>
      <p className="page-sub">Search resale tickets by event, location, date, type and price.</p>

      <form onSubmit={onSearch} className="filters">
        <input name="q" placeholder="Search event or venue" value={form.q} onChange={onChange} />
        <input name="event" placeholder="Event name" value={form.event} onChange={onChange} />
        <input name="venue" placeholder="Location / venue" value={form.venue} onChange={onChange} />
        <input name="date" type="date" value={form.date} onChange={onChange} />
        <select name="type" value={form.type} onChange={onChange}>
          <option value="">Any type</option>
          {TICKET_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <input name="min_price" type="number" min="0" placeholder="Min price" value={form.min_price} onChange={onChange} />
        <input name="max_price" type="number" min="0" placeholder="Max price" value={form.max_price} onChange={onChange} />
        <select name="sort" value={form.sort} onChange={onChange}>
          <option value="date_asc">Soonest event</option>
          <option value="price_asc">Price: low to high</option>
          <option value="price_desc">Price: high to low</option>
          <option value="newest">Newest listed</option>
        </select>
        <div className="actions">
          <button type="submit">Search</button>
          <button type="button" onClick={onReset}>Reset</button>
        </div>
      </form>

      {error && <p className="err">{error}</p>}
      {loading && <p className="muted">Searching...</p>}
      {!loading && result && result.total === 0 && <p className="muted">No tickets found. Try changing your filters.</p>}
      {!loading && result && result.total > 0 && (
        <>
          <p className="muted">{result.total} ticket(s) found</p>
          <div className="grid-cards">
            {result.tickets.map((t) => (
              <TicketCard key={t.id} ticket={t} />
            ))}
          </div>
          <p style={{ marginTop: '1.5rem', display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <button className="btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span className="muted">Page {result.page} of {result.pages}</span>
            <button className="btn-sm" disabled={page >= result.pages} onClick={() => setPage(page + 1)}>Next</button>
          </p>
        </>
      )}
    </div>
  );
}
