import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { SearchIcon } from './Icons.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [q, setQ] = useState('');

  function onSearch(e) {
    e.preventDefault();
    navigate(`/tickets${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`);
  }

  function onLogout() {
    logout();
    navigate('/login');
  }

  const isAdmin = user && user.user_type === 'admin';

  return (
    <header className="nav">
      <div className="container nav-inner">
        <Link to="/" className="brand" aria-label="encore home">encore</Link>

        <form className="nav-search" onSubmit={onSearch}>
          <SearchIcon />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search events, venues..." />
        </form>

        <nav className="nav-links">
          <Link to="/tickets" className="link">Browse</Link>
          {user && <Link to="/my-listings" className="link">My listings</Link>}
          {user && <Link to="/transactions" className="link">Transactions</Link>}
          {isAdmin && <Link to="/admin" className="link">Admin</Link>}
          <Link to="/list-ticket" className="btn btn-sm">
            <span className="long">Sell your ticket</span>
            <span className="short">Sell</span>
          </Link>
          {user ? (
            <>
              <Link to="/dashboard" className="avatar" title={user.name}>{user.name.charAt(0).toUpperCase()}</Link>
              <button className="btn-sm logout-top" onClick={onLogout}>Logout</button>
            </>
          ) : (
            <Link to="/login" className="btn btn-white btn-sm">Sign in</Link>
          )}
        </nav>
      </div>

      {/* Small screens: the links move into a scrollable row under the bar */}
      <div className="subnav container">
        <Link to="/tickets">Browse</Link>
        {user && <Link to="/my-listings">My listings</Link>}
        {user && <Link to="/transactions">Transactions</Link>}
        {isAdmin && <Link to="/admin">Admin</Link>}
        {user && <button onClick={onLogout}>Logout</button>}
      </div>
    </header>
  );
}
