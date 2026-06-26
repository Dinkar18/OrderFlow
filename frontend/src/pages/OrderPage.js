import React, { useState } from 'react';
import { orderService } from '../services/api';

export default function OrderPage({ user }) {
  const [productId, setProductId] = useState('1');
  const [quantity, setQuantity] = useState('1');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const products = [
    { id: 1, name: 'Wireless Mouse', price: 29.99 },
    { id: 2, name: 'Mechanical Keyboard', price: 79.99 },
    { id: 3, name: 'USB-C Hub', price: 49.99 },
    { id: 4, name: 'Monitor Stand', price: 39.99 },
    { id: 5, name: 'Webcam HD', price: 59.99 },
  ];

  const handleOrder = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    try {
      const token = localStorage.getItem('token');
      const payload = JSON.parse(atob(token.split('.')[1]));
      const res = await orderService.placeOrder(payload.userId, parseInt(productId), parseInt(quantity));
      setResult(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Order failed');
    }
  };

  return (
    <div style={styles.container}>
      <h2>Place Order</h2>
      <form onSubmit={handleOrder} style={styles.form}>
        <label>Product:</label>
        <select value={productId} onChange={(e) => setProductId(e.target.value)} style={styles.input}>
          {products.map((p) => (
            <option key={p.id} value={p.id}>{p.name} — ${p.price}</option>
          ))}
        </select>

        <label>Quantity:</label>
        <input
          type="number"
          min="1"
          max="50"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          style={styles.input}
        />

        <button type="submit" style={styles.button}>Place Order</button>
      </form>

      {error && <p style={styles.error}>{error}</p>}
      {result && (
        <div style={styles.result}>
          <h3>Order Placed!</h3>
          <p><strong>Order ID:</strong> {result.orderId}</p>
          <p><strong>Status:</strong> {result.status}</p>
          <p><strong>Amount:</strong> ${result.amount}</p>
        </div>
      )}
    </div>
  );
}

const styles = {
  container: { padding: '24px', maxWidth: '500px' },
  form: { display: 'flex', flexDirection: 'column', gap: '12px' },
  input: { padding: '10px', border: '1px solid #ddd', borderRadius: '4px', fontSize: '14px' },
  button: { padding: '12px', background: '#34a853', color: '#fff', border: 'none', borderRadius: '4px', fontSize: '16px', cursor: 'pointer' },
  error: { color: '#d93025', marginTop: '12px' },
  result: { marginTop: '20px', padding: '16px', background: '#e8f5e9', borderRadius: '8px' },
};
