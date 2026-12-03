import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api.js';
import TicketForm from '../components/TicketForm.jsx';

export default function ListTicket() {
  const prefill = (useLocation().state || {}).prefill;
  const [listingId, setListingId] = useState(null);
  const [formKey, setFormKey] = useState(0);

  async function submit(form) {
    const d = await api('/tickets', { method: 'POST', body: form });
    setListingId(d.listing_id);
    setFormKey((k) => k + 1); // clears the form
  }

  return (
    <div className="container page">
      <h1 className="page-title">Sell your ticket</h1>
      <p className="page-sub">List an unused event ticket and reach buyers in minutes.</p>
      <div className="panel panel-split">
        <div className="left">
          <h2>{prefill ? 'Resell your ticket' : 'Ticket details'}</h2>
          {listingId && (
            <p className="ok">
              Ticket listed successfully. Listing ID: <b>{listingId}</b>. <Link to="/my-listings">View my listings</Link>
            </p>
          )}
          <TicketForm key={formKey} initial={formKey === 0 ? prefill : undefined} onSubmit={submit} submitLabel="List ticket" />
        </div>
        <div className="right">
          <h2>How it works</h2>
          <ol className="steps">
            <li><span className="dot">1</span><div><b>Enter your ticket details</b><span>Event, Ticket ID, venue, seat, type and date.</span></div></li>
            <li><span className="dot">2</span><div><b>Set your price</b><span>You choose the selling price. You can change it later.</span></div></li>
            <li><span className="dot">3</span><div><b>Get listed</b><span>Your ticket gets a Listing ID and appears in search for buyers.</span></div></li>
          </ol>
        </div>
      </div>
    </div>
  );
}
