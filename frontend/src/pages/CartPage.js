import React from 'react';
import { orderService } from '../services/api';

export default function CartPage({ cart, setCart }) {
  const updateQty = (id, delta) => {
    setCart(prev => prev.map(item =>
      item.id === id ? { ...item, qty: Math.max(1, item.qty + delta) } : item
    ));
  };

  const removeItem = (id) => setCart(prev => prev.filter(item => item.id !== id));

  const total = cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  const placeOrder = async () => {
    try {
      for (const item of cart) {
        const key = `${Date.now()}-${item.id}`;
        await orderService.placeOrder(item.id, item.qty, key);
      }
      alert(`✅ Order placed! ${cart.length} item(s) — Total: $${total.toFixed(2)}`);
      setCart([]);
    } catch (err) {
      alert('❌ Order failed: ' + (err.response?.data?.error || err.message));
    }
  };

  if (cart.length === 0) {
    return (
      <div style={styles.container}>
        <h2>🛒 Your Cart</h2>
        <p style={styles.empty}>Your cart is empty. Browse products and add items!</p>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      <h2>🛒 Your Cart ({cart.length} items)</h2>
      <div style={styles.items}>
        {cart.map(item => (
          <div key={item.id} style={styles.item}>
            <img src={item.image} alt={item.title} style={styles.img} />
            <div style={styles.info}>
              <p style={styles.itemTitle}>{item.title}</p>
              <p style={styles.itemPrice}>${item.price}</p>
            </div>
            <div style={styles.qty}>
              <button onClick={() => updateQty(item.id, -1)} style={styles.qtyBtn}>−</button>
              <span style={styles.qtyNum}>{item.qty}</span>
              <button onClick={() => updateQty(item.id, 1)} style={styles.qtyBtn}>+</button>
            </div>
            <p style={styles.subtotal}>${(item.price * item.qty).toFixed(2)}</p>
            <button onClick={() => removeItem(item.id)} style={styles.removeBtn}>✕</button>
          </div>
        ))}
      </div>
      <div style={styles.summary}>
        <h3>Total: ${total.toFixed(2)}</h3>
        <button onClick={placeOrder} style={styles.orderBtn}>Place Order</button>
      </div>
    </div>
  );
}

const styles = {
  container: { padding: '24px', maxWidth: '800px', margin: '0 auto' },
  empty: { color: '#888', fontSize: '16px', textAlign: 'center', padding: '40px' },
  items: { display: 'flex', flexDirection: 'column', gap: '12px' },
  item: { display: 'flex', alignItems: 'center', gap: '16px', background: '#fff', padding: '16px', borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' },
  img: { width: '60px', height: '60px', objectFit: 'contain' },
  info: { flex: 1 },
  itemTitle: { fontSize: '14px', margin: '0 0 4px', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  itemPrice: { fontSize: '14px', color: '#666', margin: 0 },
  qty: { display: 'flex', alignItems: 'center', gap: '8px' },
  qtyBtn: { width: '28px', height: '28px', border: '1px solid #ddd', borderRadius: '4px', background: '#f9f9f9', cursor: 'pointer', fontSize: '16px' },
  qtyNum: { fontSize: '16px', fontWeight: '600', minWidth: '20px', textAlign: 'center' },
  subtotal: { fontWeight: '700', fontSize: '16px', minWidth: '70px', textAlign: 'right' },
  removeBtn: { background: 'none', border: 'none', color: '#d93025', cursor: 'pointer', fontSize: '18px' },
  summary: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '24px', padding: '20px', background: '#fff', borderRadius: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' },
  orderBtn: { padding: '14px 32px', background: '#1a73e8', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '16px', cursor: 'pointer', fontWeight: '600' },
};
