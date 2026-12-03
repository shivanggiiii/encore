import { Link } from 'react-router-dom';

// Blue-only gradients, picked by listing id so every card looks a little different
const ARTS = [
  'linear-gradient(135deg,#1d2590,#4f5bff)',
  'linear-gradient(135deg,#0f1a6e,#3a7bff)',
  'linear-gradient(135deg,#27208f,#6a6bff)',
  'linear-gradient(135deg,#102060,#2f5bff)',
  'linear-gradient(135deg,#1a1f7a,#5a8bff)',
];

export const formatDate = (d) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
// Date and time of a transaction (the server sends an ISO timestamp), shown in Indian time
export const formatDateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
    : '-';
export const formatPrice = (p) => '₹' + Number(p).toLocaleString('en-IN');

export function TicketArt({ ticket, className = 'tcard-art' }) {
  return (
    <div className={className} style={{ background: ARTS[ticket.id % ARTS.length] }}>
      <span className="initial">{ticket.event_name.charAt(0).toUpperCase()}</span>
    </div>
  );
}

export default function TicketCard({ ticket }) {
  return (
    <Link to={`/tickets/${ticket.id}`} className="tcard">
      <div style={{ position: 'relative' }}>
        <TicketArt ticket={ticket} />
        <span className="badge">{ticket.ticket_type}</span>
        <span className="pill-dark">{formatDate(ticket.event_date)}</span>
        <span className="price-chip">{formatPrice(ticket.price)}</span>
      </div>
      <div className="tcard-body">
        <h3>{ticket.event_name}</h3>
        <p>
          {ticket.venue} · Seat {ticket.seat_no}
          {ticket.is_own && <> · <span className="own-tag">Your listing</span></>}
        </p>
      </div>
    </Link>
  );
}
