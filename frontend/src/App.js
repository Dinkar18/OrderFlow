import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import ProductsPage from './pages/ProductsPage';
import CartPage from './pages/CartPage';
import OrdersPage from './pages/OrdersPage';
import DashboardPage from './pages/DashboardPage';
import Navbar from './components/Navbar';
import { authService } from './services/api';

export default function App() {
  const [user, setUser] = useState(null);
  const [cart, setCart] = useState([]);
  const [loading, setLoading] = useState(true);

  // Check if user is already logged in (cookie exists)
  useEffect(() => {
    authService.me()
      .then(() => {
        // Cookie valid — get user info from sessionStorage (set on login)
        const name = sessionStorage.getItem('name');
        const email = sessionStorage.getItem('email');
        const role = sessionStorage.getItem('role');
        if (name) setUser({ name, email, role });
      })
      .catch(() => {}) // Not logged in
      .finally(() => setLoading(false));
  }, []);

  const handleLogin = (data) => {
    sessionStorage.setItem('name', data.name);
    sessionStorage.setItem('email', data.email);
    sessionStorage.setItem('role', data.role);
    setUser(data);
  };

  const handleLogout = async () => {
    await authService.logout();
    sessionStorage.clear();
    setUser(null);
    setCart([]);
  };

  if (loading) return <div style={{ padding: '40px', textAlign: 'center' }}>Loading...</div>;
  if (!user) return <LoginPage onLogin={handleLogin} />;

  return (
    <BrowserRouter>
      <Navbar user={user} onLogout={handleLogout} cartCount={cart.reduce((s, i) => s + i.qty, 0)} />
      <Routes>
        <Route path="/" element={<ProductsPage cart={cart} setCart={setCart} />} />
        <Route path="/cart" element={<CartPage cart={cart} setCart={setCart} />} />
        <Route path="/orders" element={<OrdersPage />} />
        {user.role === 'ADMIN' && <Route path="/dashboard" element={<DashboardPage />} />}
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </BrowserRouter>
  );
}
