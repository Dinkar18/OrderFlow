import axios from 'axios';

const AUTH_API = 'http://localhost:8085';
const ORDER_API = 'http://localhost:8081';
const ANALYTICS_API = 'http://localhost:8084';
const FAKESTORE_API = 'https://fakestoreapi.com';

// Internal API client (sends cookies)
const api = axios.create({ withCredentials: true });

// External API client (no cookies)
const external = axios.create();

export const authService = {
  signup: (name, email, password) =>
    api.post(`${AUTH_API}/auth/signup`, { name, email, password }),
  login: (email, password) =>
    api.post(`${AUTH_API}/auth/login`, { email, password }),
  logout: () =>
    api.post(`${AUTH_API}/auth/logout`),
  me: () =>
    api.get(`${AUTH_API}/auth/me`),
};

export const productService = {
  getAll: () => external.get(`${FAKESTORE_API}/products`),
  getById: (id) => external.get(`${FAKESTORE_API}/products/${id}`),
  getCategories: () => external.get(`${FAKESTORE_API}/products/categories`),
  getByCategory: (cat) => external.get(`${FAKESTORE_API}/products/category/${cat}`),
};

export const orderService = {
  placeOrder: (productId, quantity, idempotencyKey) =>
    api.post(`${ORDER_API}/orders`, { productId, quantity, idempotencyKey }),
  getMyOrders: (page = 0, size = 10) =>
    api.get(`${ORDER_API}/orders?page=${page}&size=${size}`),
  getOrder: (orderId) =>
    api.get(`${ORDER_API}/orders/${orderId}`),
};

export const analyticsService = {
  getDashboard: () => api.get(`${ANALYTICS_API}/analytics`),
  getPipelineStatus: () => external.get(`${ANALYTICS_API}/pipeline/status`),
};
