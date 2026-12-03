import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state || {}).from || '/dashboard';
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(form.email, form.password);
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
        <h2>Sign in to your account</h2>
        {error && <p className="err">{error}</p>}
        <form onSubmit={onSubmit}>
          <label>Email address</label>
          <input name="email" type="email" value={form.email} onChange={onChange} placeholder="you@example.com" required />
          <label>Password</label>
          <input name="password" type="password" value={form.password} onChange={onChange} required />
          <button type="submit" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
        </form>
        <p className="alt">New here? <Link to="/register">Create an account</Link></p>
      </div>
    </div>
  );
}
