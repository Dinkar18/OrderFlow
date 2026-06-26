import React from 'react';
import { Link, useNavigate } from 'react-router-dom';

export default function Navbar({ user, onLogout, cartCount }) {
  const navigate = useNavigate();

  return (
    <nav style={styles.nav}>
      <Link to="/" style={styles.brand}>🛍️ OrderFlow</Link>
      <div style={styles.links}>
        <Link to="/" style={styles.link}>Products</Link>
        <Link to="/orders" style={styles.link}>My Orders</Link>
        {user?.role === 'ADMIN' && <Link to="/dashboard" style={styles.link}>📊 Dashboard</Link>}
        <Link to="/cart" style={styles.link}>
          🛒 {cartCount > 0 && <span style={styles.badge}>{cartCount}</span>}
        </Link>
        <span style={styles.name}>{user?.name}</span>
        <span style={styles.role}>{user?.role}</span>
        <button onClick={() => { onLogout(); navigate('/'); }} style={styles.logout}>Logout</button>
      </div>
    </nav>
  );
}

const styles = {
  nav: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 24px', background: '#1a73e8', color: '#fff', position: 'sticky', top: 0, zIndex: 100 },
  brand: { fontSize: '20px', fontWeight: 'bold', color: '#fff', textDecoration: 'none' },
  links: { display: 'flex', alignItems: 'center', gap: '16px' },
  link: { color: '#fff', textDecoration: 'none', fontSize: '14px' },
  badge: { background: '#ea4335', color: '#fff', borderRadius: '50%', padding: '2px 6px', fontSize: '11px', marginLeft: '4px' },
  name: { color: '#c8e6ff', fontSize: '14px' },
  role: { background: 'rgba(255,255,255,0.2)', padding: '2px 8px', borderRadius: '4px', fontSize: '11px' },
  logout: { padding: '6px 12px', background: 'rgba(255,255,255,0.2)', color: '#fff', border: '1px solid rgba(255,255,255,0.4)', borderRadius: '4px', cursor: 'pointer', fontSize: '13px' },
};
