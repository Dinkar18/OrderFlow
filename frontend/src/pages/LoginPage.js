import React, { useState } from 'react';
import { authService } from '../services/api';

export default function LoginPage({ onLogin }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignup, setIsSignup] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isSignup) {
        const res = await authService.signup(name, email, password);
        onLogin(res.data);  // Auto-login after signup
      } else {
        const res = await authService.login(email, password);
        onLogin(res.data);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h1 style={styles.title}>🛍️ OrderFlow</h1>
        <h2 style={styles.subtitle}>{isSignup ? 'Create Account' : 'Sign In'}</h2>

        {error && <div style={styles.error}>❌ {error}</div>}

        <form onSubmit={handleSubmit}>
          {isSignup && (
            <input type="text" placeholder="Full Name" value={name}
              onChange={(e) => setName(e.target.value)} style={styles.input} required />
          )}
          <input type="email" placeholder="Email" value={email}
            onChange={(e) => setEmail(e.target.value)} style={styles.input} required />
          <input type="password" placeholder="Password (min 6 chars)" value={password}
            onChange={(e) => setPassword(e.target.value)} style={styles.input} required minLength={6} />
          <button type="submit" style={styles.button} disabled={loading}>
            {loading ? '⏳ Please wait...' : (isSignup ? 'Sign Up' : 'Login')}
          </button>
        </form>
        <p style={styles.toggle} onClick={() => { setIsSignup(!isSignup); setError(''); }}>
          {isSignup ? 'Already have an account? Login' : "Don't have an account? Sign Up"}
        </p>
      </div>
    </div>
  );
}

const styles = {
  container: { display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', background: '#f0f2f5' },
  card: { background: '#fff', padding: '40px', borderRadius: '12px', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', width: '380px' },
  title: { color: '#1a73e8', margin: '0 0 4px 0', fontSize: '28px' },
  subtitle: { margin: '0 0 20px', fontWeight: '400', color: '#555' },
  input: { width: '100%', padding: '12px', marginBottom: '12px', border: '1px solid #ddd', borderRadius: '6px', fontSize: '14px', boxSizing: 'border-box' },
  button: { width: '100%', padding: '12px', background: '#1a73e8', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '16px', cursor: 'pointer', fontWeight: '600' },
  error: { background: '#fdecea', color: '#d93025', padding: '10px 12px', borderRadius: '6px', marginBottom: '12px', fontSize: '14px' },
  toggle: { textAlign: 'center', color: '#1a73e8', cursor: 'pointer', marginTop: '16px', fontSize: '14px' },
};
