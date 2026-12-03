import { useState } from 'react';

export const TICKET_TYPES = ['General', 'VIP', 'Premium', 'Balcony', 'Standing'];
const today = new Date().toLocaleDateString('en-CA'); // local date, YYYY-MM-DD

// Shared form for listing and editing a ticket.
// editMode: Ticket ID is shown but cannot be changed.
export default function TicketForm({ initial, onSubmit, submitLabel, editMode = false }) {
  const [form, setForm] = useState({
    event_name: '',
    ticket_code: '',
    venue: '',
    seat_no: '',
    ticket_type: 'General',
    price: '',
    event_date: '',
    ...initial,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function handle(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onSubmit(form);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handle}>
      {error && <p className="err">{error}</p>}
      <label>Event name</label>
      <input name="event_name" value={form.event_name} onChange={onChange} required />
      <label>Ticket ID {editMode && '(cannot be changed)'}</label>
      <input name="ticket_code" value={form.ticket_code} onChange={onChange} required disabled={editMode} />
      <label>Venue</label>
      <input name="venue" value={form.venue} onChange={onChange} required />
      <label>Seat number</label>
      <input name="seat_no" value={form.seat_no} onChange={onChange} required />
      <label>Ticket type</label>
      <select name="ticket_type" value={form.ticket_type} onChange={onChange}>
        {TICKET_TYPES.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      <label>Selling price (₹)</label>
      <input name="price" type="number" min="1" step="0.01" value={form.price} onChange={onChange} required />
      <label>Event date</label>
      <input name="event_date" type="date" min={today} value={form.event_date} onChange={onChange} required />
      <button type="submit" disabled={busy}>{busy ? 'Please wait...' : submitLabel}</button>
    </form>
  );
}
