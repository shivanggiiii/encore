import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state || {}).from || '/dashboard';
  const [form, setForm] = useState({ name: '', email: '', phone: '', address: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register(form);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <Link to="/" className="brand" aria-label="encore home">encore</Link>
        <h2>Create your account</h2>
        {error && <p className="err">{error}</p>}
        <form onSubmit={onSubmit}>
          <label>Name</label>
          <input name="name" value={form.name} onChange={onChange} required />
          <label>Email address</label>
          <input name="email" type="email" value={form.email} onChange={onChange} required />
          <label>Phone number (10 digits)</label>
          <input name="phone" value={form.phone} onChange={onChange} required />
          <label>Address (optional)</label>
          <input name="address" value={form.address} onChange={onChange} />
          <label>Password (min 6 characters)</label>
          <input name="password" type="password" value={form.password} onChange={onChange} required />
          <button type="submit" disabled={busy}>{busy ? 'Creating...' : 'Create account'}</button>
        </form>
        <p className="alt">Already registered? <Link to="/login">Sign in</Link></p>
      </div>
    </div>
  );
}
