import React, { useState, useEffect } from 'react';
import { orderService } from '../services/api';

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const fetchOrders = async (p) => {
    try {
      const res = await orderService.getMyOrders(p);
      setOrders(res.data.content || []);
      setTotalPages(res.data.totalPages || 0);
    } catch (err) {
      console.error('Failed to load orders', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchOrders(page); }, [page]);

  if (loading) return <div style={{ padding: '24px' }}>Loading orders...</div>;

  return (
    <div style={styles.container}>
      <h2>📦 My Orders</h2>
      {orders.length === 0 ? (
        <p style={styles.empty}>No orders yet. Start shopping!</p>
      ) : (
        <>
          <div style={styles.table}>
            <div style={styles.header}>
              <span>Order ID</span>
              <span>Product</span>
              <span>Qty</span>
              <span>Amount</span>
              <span>Status</span>
              <span>Date</span>
            </div>
            {orders.map(order => (
              <div key={order.orderId} style={styles.row}>
                <span style={styles.orderId}>{order.orderId.substring(0, 8)}...</span>
                <span>#{order.productId}</span>
                <span>{order.quantity}</span>
                <span style={styles.amount}>${order.amount}</span>
                <span style={{...styles.status, background: order.status === 'PLACED' ? '#e8f5e9' : '#fff3e0'}}>
                  {order.status}
                </span>
                <span style={styles.date}>{new Date(order.createdAt).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
          <div style={styles.pagination}>
            <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0} style={styles.pageBtn}>← Prev</button>
            <span>Page {page + 1} of {totalPages}</span>
            <button onClick={() => setPage(p => p + 1)} disabled={page >= totalPages - 1} style={styles.pageBtn}>Next →</button>
          </div>
        </>
      )}
    </div>
  );
}

const styles = {
  container: { padding: '24px', maxWidth: '900px', margin: '0 auto' },
  empty: { color: '#888', textAlign: 'center', padding: '40px' },
  table: { background: '#fff', borderRadius: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', overflow: 'hidden' },
  header: { display: 'grid', gridTemplateColumns: '2fr 1fr 0.5fr 1fr 1fr 1fr', padding: '12px 16px', background: '#f8f9fa', fontSize: '13px', fontWeight: '600', color: '#666' },
  row: { display: 'grid', gridTemplateColumns: '2fr 1fr 0.5fr 1fr 1fr 1fr', padding: '14px 16px', borderTop: '1px solid #f0f0f0', alignItems: 'center', fontSize: '14px' },
  orderId: { fontFamily: 'monospace', fontSize: '12px' },
  amount: { fontWeight: '600', color: '#1a73e8' },
  status: { padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '600', textAlign: 'center' },
  date: { color: '#888', fontSize: '13px' },
  pagination: { display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '16px', marginTop: '20px' },
  pageBtn: { padding: '8px 16px', border: '1px solid #ddd', borderRadius: '4px', background: '#fff', cursor: 'pointer' },
};
