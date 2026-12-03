import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { TicketArt, formatDate, formatPrice } from '../components/TicketCard.jsx';

export default function TicketDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [t, setT] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/tickets/${id}`)
      .then((d) => setT(d.listing))
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) return <div className="container page"><p className="err">{error}</p></div>;
  if (!t) return <div className="container page"><p className="muted">Loading...</p></div>;

  return (
    <div className="container page">
      <p><Link to="/tickets">← Back to search</Link></p>
      <div className="detail-grid">
        <div className="detail-art"><TicketArt ticket={t} className="tcard-art" /></div>
        <div>
          <span className="status">{t.ticket_type}</span>
          <h1 className="page-title" style={{ marginTop: '0.6rem' }}>{t.event_name}</h1>
          <div className="big-price">{formatPrice(t.price)}</div>
          <div className="detail-list">
            <div><span className="k">Date</span><b>{formatDate(t.event_date)}</b></div>
            <div><span className="k">Venue</span><b>{t.venue}</b></div>
            <div><span className="k">Seat</span><b>{t.seat_no}</b></div>
            <div><span className="k">Seller</span><b>{t.is_own ? 'You' : t.seller_name}</b></div>
            <div><span className="k">Listing ID</span><b>{t.id}</b></div>
            <div><span className="k">Status</span><span className={`status ${t.status}`}>{t.status}</span></div>
          </div>
          {t.is_own ? (
            <p className="muted">This is your own listing.</p>
          ) : t.status === 'available' ? (
            <button className="btn-primary" style={{ width: '100%', padding: '0.9rem' }} onClick={() => navigate(`/checkout/${t.id}`)}>
              Buy ticket
            </button>
          ) : (
            <p className="muted">This ticket is no longer available.</p>
          )}
        </div>
      </div>
    </div>
  );
}
