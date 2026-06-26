import React, { useState, useEffect } from 'react';
import { analyticsService } from '../services/api';

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [pipeline, setPipeline] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);

  const productNames = {
    '1': 'Wireless Mouse',
    '2': 'Mechanical Keyboard',
    '3': 'USB-C Hub',
    '4': 'Monitor Stand',
    '5': 'Webcam HD',
  };

  const fetchData = async () => {
    try {
      const dashRes = await analyticsService.getDashboard();
      setData(dashRes.data);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      console.error('Failed to load analytics:', err);
    }
    try {
      const pipeRes = await analyticsService.getPipelineStatus();
      setPipeline(pipeRes.data);
    } catch (err) {
      // Pipeline status is optional
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);

  if (loading) return <p style={{ padding: '24px' }}>Loading analytics...</p>;
  if (!data) return <p style={{ padding: '24px' }}>Failed to load analytics</p>;

  const successRate = data.totalOrders > 0 ? ((data.totalOrders / data.totalOrders) * 100).toFixed(1) : '0';

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h2 style={styles.title}>📊 Analytics Dashboard</h2>
        <span style={styles.badge}>Live</span>
      </div>

      {/* Metric Cards */}
      <div style={styles.grid}>
        <MetricCard icon="📦" value={data.ordersThisHour} label="Orders This Hour" color="#1a73e8" />
        <MetricCard icon="🛒" value={data.totalOrders} label="Total Orders" color="#34a853" />
        <MetricCard icon="💰" value={`$${data.totalRevenue.toLocaleString()}`} label="Total Revenue" color="#ea4335" />
        <MetricCard icon="✅" value={`${successRate}%`} label="Success Rate" color="#fbbc04" />
      </div>

      {/* Top Products */}
      <div style={styles.section}>
        <h3 style={styles.sectionTitle}>🏆 Top Products</h3>
        {data.topProducts && data.topProducts.length > 0 ? (
          <div style={styles.tableWrapper}>
            <table style={styles.table}>
              <thead>
                <tr style={styles.tableHeader}>
                  <th style={styles.th}>Rank</th>
                  <th style={styles.th}>Product</th>
                  <th style={styles.th}>Orders</th>
                  <th style={styles.th}>Share</th>
                </tr>
              </thead>
              <tbody>
                {data.topProducts.map((p, i) => {
                  const share = ((p.orderCount / data.totalOrders) * 100).toFixed(0);
                  return (
                    <tr key={i} style={styles.tableRow}>
                      <td style={styles.td}>
                        <span style={styles.rank}>{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i+1}`}</span>
                      </td>
                      <td style={styles.td}>{productNames[p.productId] || `Product #${p.productId}`}</td>
                      <td style={styles.td}><strong>{p.orderCount}</strong></td>
                      <td style={styles.td}>
                        <div style={styles.barBg}>
                          <div style={{...styles.barFill, width: `${share}%`}}></div>
                        </div>
                        <span style={styles.shareText}>{share}%</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={styles.empty}>No orders yet — place your first order!</p>
        )}
      </div>

      {/* Event Flow Status */}
      <div style={styles.section}>
        <h3 style={styles.sectionTitle}>⚡ Event Pipeline Status {pipeline?.totalEvents != null && <span style={styles.eventCount}>({pipeline.totalEvents} events processed)</span>}</h3>
        <div style={styles.pipeline}>
          <PipelineStep icon="📝" label="Order Placed" status="active" pending={0} />
          <div style={styles.arrow}>→</div>
          <PipelineStep icon="📦" label="Inventory" status={pipeline?.inventory?.status || 'unknown'} pending={pipeline?.inventory?.pending || 0} />
          <div style={styles.arrow}>→</div>
          <PipelineStep icon="🔔" label="Notification" status={pipeline?.notification?.status || 'unknown'} pending={pipeline?.notification?.pending || 0} />
          <div style={styles.arrow}>→</div>
          <PipelineStep icon="📊" label="Analytics" status={pipeline?.analytics?.status || 'unknown'} pending={pipeline?.analytics?.pending || 0} />
        </div>
      </div>

      <p style={styles.footer}>
        Last updated: {lastUpdated} • Auto-refreshing every 5 seconds
      </p>
    </div>
  );
}

function MetricCard({ icon, value, label, color }) {
  return (
    <div style={styles.card}>
      <div style={styles.cardIcon}>{icon}</div>
      <h3 style={{...styles.metric, color}}>{value}</h3>
      <p style={styles.cardLabel}>{label}</p>
    </div>
  );
}

function PipelineStep({ icon, label, status, pending }) {
  const isActive = status === 'CAUGHT_UP' || status === 'active';
  const isProcessing = status === 'PROCESSING';
  const borderColor = isActive ? '#34a853' : isProcessing ? '#fbbc04' : '#ccc';
  const bgColor = isActive ? '#e8f5e9' : isProcessing ? '#fff8e1' : '#fafafa';
  const dotColor = isActive ? '#34a853' : isProcessing ? '#fbbc04' : '#ccc';
  const statusText = isActive ? '✓ Caught up' : isProcessing ? `⏳ ${pending} pending` : '○ Unknown';

  return (
    <div style={styles.step}>
      <div style={{...styles.stepIcon, background: bgColor, borderColor}}>
        {icon}
      </div>
      <span style={styles.stepLabel}>{label}</span>
      <span style={{...styles.stepStatus, color: dotColor}}>{statusText}</span>
    </div>
  );
}

const styles = {
  container: { padding: '32px', maxWidth: '900px', margin: '0 auto', fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif' },
  header: { display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' },
  title: { margin: 0, fontSize: '24px' },
  badge: { background: '#34a853', color: '#fff', padding: '4px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: '600', animation: 'pulse 2s infinite' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '32px' },
  card: { background: '#fff', padding: '24px 16px', borderRadius: '12px', boxShadow: '0 2px 12px rgba(0,0,0,0.08)', textAlign: 'center', transition: 'transform 0.2s' },
  cardIcon: { fontSize: '28px', marginBottom: '8px' },
  metric: { fontSize: '28px', margin: '0 0 4px 0', fontWeight: '700' },
  cardLabel: { color: '#666', fontSize: '13px', margin: 0 },
  section: { background: '#fff', borderRadius: '12px', padding: '24px', boxShadow: '0 2px 12px rgba(0,0,0,0.08)', marginBottom: '24px' },
  sectionTitle: { margin: '0 0 16px 0', fontSize: '18px' },
  tableWrapper: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse' },
  tableHeader: { background: '#f8f9fa' },
  th: { padding: '12px 16px', textAlign: 'left', fontSize: '13px', color: '#666', fontWeight: '600', borderBottom: '2px solid #eee' },
  tableRow: { borderBottom: '1px solid #f0f0f0' },
  td: { padding: '14px 16px', fontSize: '14px' },
  rank: { fontSize: '18px' },
  barBg: { background: '#f0f0f0', borderRadius: '4px', height: '8px', width: '80px', display: 'inline-block', marginRight: '8px', verticalAlign: 'middle' },
  barFill: { background: '#1a73e8', borderRadius: '4px', height: '8px', transition: 'width 0.5s' },
  shareText: { fontSize: '12px', color: '#888' },
  empty: { color: '#888', textAlign: 'center', padding: '20px' },
  pipeline: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '16px 0' },
  arrow: { color: '#ccc', fontSize: '20px' },
  step: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' },
  stepIcon: { width: '48px', height: '48px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px', border: '2px solid #34a853' },
  stepLabel: { fontSize: '11px', color: '#555', fontWeight: '500' },
  stepStatus: { fontSize: '10px', fontWeight: '600' },
  stepDot: { color: '#34a853', fontSize: '8px' },
  eventCount: { fontSize: '13px', fontWeight: '400', color: '#888' },
  footer: { textAlign: 'center', color: '#999', fontSize: '12px', marginTop: '16px' },
};
