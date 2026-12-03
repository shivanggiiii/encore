import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import TicketForm from '../components/TicketForm.jsx';

export default function EditListing() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [listing, setListing] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/tickets/${id}`)
      .then((d) => setListing(d.listing))
      .catch((e) => setError(e.message));
  }, [id]);

  async function submit(form) {
    const { ticket_code, ...changes } = form; // Ticket ID cannot be changed
    await api(`/tickets/${id}`, { method: 'PUT', body: changes });
    navigate('/my-listings');
  }

  if (error) return <div className="container page"><p className="err">{error}</p></div>;
  if (!listing) return <div className="container page"><p className="muted">Loading...</p></div>;

  return (
    <div className="container page" style={{ maxWidth: 640 }}>
      <h1 className="page-title">Edit listing #{listing.id}</h1>
      <p className="page-sub">Update the price or details of your listing.</p>
      <div className="panel">
        <TicketForm initial={listing} onSubmit={submit} submitLabel="Save changes" editMode />
      </div>
    </div>
  );
}
