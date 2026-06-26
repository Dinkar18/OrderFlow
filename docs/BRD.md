# Business Requirement Document (BRD)

## Project Name
**OrderFlow** — Event-Driven Order Processing Platform

## Document Version
| Version | Date       | Author | Description     |
|---------|------------|--------|-----------------|
| 1.0     | 2026-06-23 | —      | Initial version |

---

## 1. Problem Statement

Modern e-commerce systems require multiple operations after an order is placed — inventory updates, notifications, analytics tracking, etc. Executing all these tasks synchronously:

- Increases API response time
- Creates tightly coupled services
- Reduces fault tolerance (one failure cascades)
- Limits horizontal scalability

**Solution:** An event-driven architecture that decouples order processing from downstream operations, enabling independent scaling, graceful failure handling, and sub-300ms response times.

---

## 2. Business Objectives

| # | Objective                                       | Success Metric          |
|---|-------------------------------------------------|-------------------------|
| 1 | Process orders asynchronously                   | < 300ms API response    |
| 2 | Update inventory in real-time                   | Stock accuracy ≥ 99.9%  |
| 3 | Send multi-channel notifications                | Delivery rate ≥ 98%     |
| 4 | Generate real-time analytics                    | Dashboard lag < 5s      |
| 5 | Handle failures gracefully with retry/fallback  | Zero silent data loss   |

---

## 3. Stakeholders

| Role             | Responsibility                          |
|------------------|-----------------------------------------|
| Customers        | Place orders, receive notifications     |
| Admins           | Monitor analytics, manage products      |
| Operations Team  | Monitor system health, handle incidents |

---

## 4. Functional Requirements

### 4.1 User Management

| Feature | Description                        |
|---------|------------------------------------|
| Signup  | Register with email and password   |
| Login   | Authenticate and receive JWT token |
| Auth    | JWT-based stateless authentication |

### 4.2 Order Placement

**Input:**
```json
{
  "userId": 1,
  "productId": 101,
  "quantity": 2
}
```

**Output:**
```json
{
  "orderId": "ORD123",
  "status": "PLACED",
  "timestamp": "2026-06-23T10:00:00Z"
}
```

### 4.3 Event Generation

On successful order placement, emit an `OrderPlaced` event to the message queue containing:
- `orderId`
- `userId`
- `productId`
- `quantity`
- `timestamp`

### 4.4 Inventory Update

- Inventory Service subscribes to `OrderPlaced` events
- Decrements stock: `stock -= quantity`
- Emits `InventoryUpdated` event on success
- Emits `InventoryFailed` event if stock insufficient

### 4.5 Notification Service

Triggered by `InventoryUpdated` event. Sends:
- Email confirmation
- SMS notification
- Push notification

### 4.6 Analytics Service

Tracks:
- Orders per hour
- Revenue (real-time)
- Top products
- Order success/failure rate

---

## 5. REST API Specification

### Authentication
| Method | Endpoint       | Description         |
|--------|----------------|---------------------|
| POST   | /auth/signup   | Register new user   |
| POST   | /auth/login    | Login, returns JWT  |

### Orders
| Method | Endpoint       | Description              |
|--------|----------------|--------------------------|
| POST   | /orders        | Place a new order        |
| GET    | /orders/{id}   | Get order by ID          |
| GET    | /orders        | List orders (paginated)  |

### Inventory
| Method | Endpoint       | Description              |
|--------|----------------|--------------------------|
| GET    | /inventory     | Get current stock levels |

### Analytics
| Method | Endpoint       | Description              |
|--------|----------------|--------------------------|
| GET    | /analytics     | Get analytics dashboard  |

---

## 6. Database Design (Summary)

| Table    | Key Columns                          |
|----------|--------------------------------------|
| Users    | id, email, password (hashed)         |
| Orders   | order_id, user_id, status, amount    |
| Products | product_id, name, stock, price       |
| Events   | event_id, order_id, event_type, status |

---

## 7. Non-Functional Requirements

| Requirement   | Target           |
|---------------|------------------|
| Availability  | 99.9% uptime     |
| Latency       | < 300ms (P95)    |
| Throughput    | 5,000 orders/hour |
| Data Durability | No silent loss  |
| Security      | JWT + HTTPS      |

---

## 8. Production Concepts

| Concept              | Purpose                                 |
|----------------------|-----------------------------------------|
| Redis Cache          | Reduce DB load, cache hot data          |
| Database Indexing    | Fast query performance                  |
| Retry Mechanism      | Handle transient failures               |
| Rate Limiting        | Prevent abuse                           |
| Circuit Breaker      | Isolate failing downstream services     |
| Exponential Backoff  | Graceful retry spacing                  |
| Docker               | Containerized deployment                |

---

## 9. Tech Stack

| Layer      | Technology        |
|------------|-------------------|
| Frontend   | React             |
| Backend    | Java, Spring Boot |
| Database   | PostgreSQL        |
| Cache      | Redis             |
| Messaging  | Redis Pub/Sub (or RabbitMQ/Kafka for scale) |
| Container  | Docker            |

---

## 10. Assumptions & Constraints

**Assumptions:**
- Single region deployment initially
- Payment processing is out of scope (orders are pre-paid)
- Products are pre-seeded in the database

**Constraints:**
- Must run on Docker for portability
- JWT tokens expire in 24 hours
- Event processing must be idempotent

---

## 11. Risks

| Risk                          | Mitigation                        |
|-------------------------------|-----------------------------------|
| Event queue message loss      | Persistent queue + dead letter queue |
| Inventory oversell            | Optimistic locking on stock update |
| Notification service downtime | Retry with exponential backoff    |
| Database bottleneck           | Read replicas + Redis caching     |

---

## 12. Acceptance Criteria

- [ ] User can sign up, log in, and place an order in < 300ms
- [ ] Inventory is updated within 2 seconds of order placement
- [ ] Notifications are sent within 5 seconds
- [ ] Analytics dashboard reflects orders within 5 seconds
- [ ] Failed events are retried up to 3 times with backoff
- [ ] System handles 5,000 orders/hour without degradation
