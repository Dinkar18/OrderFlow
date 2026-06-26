import React, { useState, useEffect } from 'react';
import { productService } from '../services/api';

export default function ProductsPage({ cart, setCart }) {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([productService.getAll(), productService.getCategories()])
      .then(([prodRes, catRes]) => {
        setProducts(prodRes.data);
        setCategories(catRes.data);
        setLoading(false);
      });
  }, []);

  const filteredProducts = selectedCategory === 'all'
    ? products
    : products.filter(p => p.category === selectedCategory);

  const addToCart = (product) => {
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item => item.id === product.id ? { ...item, qty: item.qty + 1 } : item);
      }
      return [...prev, { ...product, qty: 1 }];
    });
  };

  if (loading) return <div style={styles.loading}>Loading products...</div>;

  if (selectedProduct) {
    return (
      <div style={styles.container}>
        <button onClick={() => setSelectedProduct(null)} style={styles.backBtn}>← Back to Products</button>
        <div style={styles.detail}>
          <img src={selectedProduct.image} alt={selectedProduct.title} style={styles.detailImg} />
          <div style={styles.detailInfo}>
            <span style={styles.category}>{selectedProduct.category}</span>
            <h2 style={styles.detailTitle}>{selectedProduct.title}</h2>
            <p style={styles.detailPrice}>${selectedProduct.price}</p>
            <div style={styles.rating}>⭐ {selectedProduct.rating?.rate} ({selectedProduct.rating?.count} reviews)</div>
            <p style={styles.description}>{selectedProduct.description}</p>
            <button onClick={() => addToCart(selectedProduct)} style={styles.addBtn}>🛒 Add to Cart</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      <h2 style={styles.title}>🛍️ Products</h2>
      <div style={styles.filters}>
        <button onClick={() => setSelectedCategory('all')} style={selectedCategory === 'all' ? styles.activeFilter : styles.filter}>All</button>
        {categories.map(cat => (
          <button key={cat} onClick={() => setSelectedCategory(cat)} style={selectedCategory === cat ? styles.activeFilter : styles.filter}>
            {cat}
          </button>
        ))}
      </div>
      <div style={styles.grid}>
        {filteredProducts.map(product => (
          <div key={product.id} style={styles.card}>
            <img src={product.image} alt={product.title} style={styles.cardImg} onClick={() => setSelectedProduct(product)} />
            <div style={styles.cardBody}>
              <p style={styles.cardTitle} onClick={() => setSelectedProduct(product)}>{product.title}</p>
              <div style={styles.cardFooter}>
                <span style={styles.price}>${product.price}</span>
                <button onClick={() => addToCart(product)} style={styles.cartBtn}>+ Cart</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const styles = {
  container: { padding: '24px', maxWidth: '1100px', margin: '0 auto' },
  loading: { padding: '40px', textAlign: 'center', fontSize: '18px' },
  title: { margin: '0 0 16px' },
  filters: { display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' },
  filter: { padding: '8px 16px', border: '1px solid #ddd', borderRadius: '20px', background: '#fff', cursor: 'pointer', fontSize: '13px', textTransform: 'capitalize' },
  activeFilter: { padding: '8px 16px', border: '1px solid #1a73e8', borderRadius: '20px', background: '#1a73e8', color: '#fff', cursor: 'pointer', fontSize: '13px', textTransform: 'capitalize' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '20px' },
  card: { background: '#fff', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', overflow: 'hidden', display: 'flex', flexDirection: 'column' },
  cardImg: { width: '100%', height: '180px', objectFit: 'contain', padding: '16px', cursor: 'pointer', background: '#fafafa' },
  cardBody: { padding: '12px 16px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' },
  cardTitle: { fontSize: '13px', margin: '0 0 8px', cursor: 'pointer', lineHeight: '1.4', maxHeight: '40px', overflow: 'hidden' },
  cardFooter: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  price: { fontWeight: '700', fontSize: '16px', color: '#1a73e8' },
  cartBtn: { padding: '6px 12px', background: '#34a853', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' },
  backBtn: { background: 'none', border: 'none', color: '#1a73e8', cursor: 'pointer', fontSize: '14px', marginBottom: '20px' },
  detail: { display: 'flex', gap: '40px', background: '#fff', borderRadius: '12px', padding: '32px', boxShadow: '0 2px 12px rgba(0,0,0,0.08)' },
  detailImg: { width: '300px', height: '300px', objectFit: 'contain' },
  detailInfo: { flex: 1 },
  detailTitle: { margin: '8px 0', fontSize: '22px' },
  detailPrice: { fontSize: '28px', fontWeight: '700', color: '#1a73e8', margin: '12px 0' },
  category: { textTransform: 'uppercase', fontSize: '12px', color: '#888', letterSpacing: '1px' },
  rating: { fontSize: '14px', color: '#666', margin: '8px 0' },
  description: { fontSize: '14px', color: '#555', lineHeight: '1.6', marginTop: '16px' },
  addBtn: { marginTop: '20px', padding: '12px 24px', background: '#1a73e8', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '16px', cursor: 'pointer' },
};
