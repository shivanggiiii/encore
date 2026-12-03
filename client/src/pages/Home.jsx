import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { TICKET_TYPES } from '../components/TicketForm.jsx';
import TicketCard from '../components/TicketCard.jsx';
import { SearchIcon } from '../components/Icons.jsx';

export default function Home() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [latest, setLatest] = useState([]);

  useEffect(() => {
    api('/tickets/search?sort=newest&limit=6').then((d) => setLatest(d.tickets)).catch(() => {});
  }, []);

  function onSearch(e) {
    e.preventDefault();
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (type) p.set('type', type);
    navigate(`/tickets${p.toString() ? `?${p}` : ''}`);
  }

  return (
    <>
      <section className="hero">
        <div className="container">
          <h1>Can't go? Resell it. Want in? Find it.</h1>
          <p className="lead">
            A simple marketplace for event tickets. Search listings, pay at checkout and get the ticket
            transferred to your account.
          </p>
          <form className="hero-search" onSubmit={onSearch}>
            <div className="field">
              <SearchIcon />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search events or venues" />
            </div>
            <div className="field">
              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">All types</option>
                {TICKET_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
            <button type="submit">Search</button>
          </form>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <h2>Latest listings</h2>
            <Link to="/tickets">View all</Link>
          </div>
          {latest.length === 0 ? (
            <p className="muted">No tickets listed yet. <Link to="/list-ticket">Be the first to list one.</Link></p>
          ) : (
            <div className="grid-cards">
              {latest.map((t) => (
                <TicketCard key={t.id} ticket={t} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section" id="why">
        <div className="container">
          <div className="section-head"><h2>Why use encore?</h2></div>
          <div className="features">
            <div className="feature">
              <div className="num">1</div>
              <h3>List in a minute</h3>
              <p>Enter your ticket details and price. Edit or cancel your listing any time before it sells.</p>
            </div>
            <div className="feature">
              <div className="num">2</div>
              <h3>Search and compare</h3>
              <p>Filter by event, date, location, ticket type and price to find the right ticket.</p>
            </div>
            <div className="feature">
              <div className="num">3</div>
              <h3>Pay and receive</h3>
              <p>Check out with a clear bill, get a receipt, and the ticket moves to your account.</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
