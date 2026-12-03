import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <span>© {new Date().getFullYear()} encore. College project.</span>
        <div className="footer-links">
          <Link to="/tickets">Browse tickets</Link>
          <Link to="/list-ticket">Sell a ticket</Link>
          <Link to="/dashboard">Dashboard</Link>
        </div>
      </div>
    </footer>
  );
}
