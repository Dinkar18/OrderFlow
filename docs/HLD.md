# High Level Design (HLD)

## Project: OrderFlow — Event-Driven Order Processing Platform

---

## 1. System Overview

OrderFlow is a microservices-based, event-driven order processing system. The frontend communicates with an API Gateway, which routes requests to the Order Service. Post-order events are propagated asynchronously to downstream services (Inventory, Notification, Analytics) via a message queue.

---

## 2. Architecture Style

**Event-Driven Microservices** with:
- Synchronous REST APIs for client-facing operations
- Asynchronous event propagation for inter-service communication
- CQRS-lite: Commands (write) go through Order Service; Queries (read) served from cache/DB

---

## 3. High-Level Architecture

```
┌──────────────┐
│   React UI   │
└──────┬───────┘
       │ HTTPS
┌──────▼───────┐
│ API Gateway  │ ← Rate Limiting, JWT Validation
└──────┬───────┘
       │
┌──────▼───────────────────────────────────────┐
│              Order Service                     │
│  (Place Order → Persist → Emit Event)         │
└──────┬───────────────────────────────────────┘
       │ Publish: OrderPlaced
┌──────▼───────┐
│ Event Queue  │ ← Redis Pub/Sub / RabbitMQ
└──┬───┬───┬───┘
   │   │   │
   ▼   ▼   ▼
┌─────┐ ┌──────────┐ ┌───────────┐
│Inv. │ │Notif.    │ │Analytics  │
│Svc  │ │Service   │ │Service    │
└──┬──┘ └──────────┘ └─────┬─────┘
   │                        │
   ▼                        ▼
┌─────────┐           ┌─────────┐
│PostgreSQL│           │  Redis  │
└─────────┘           └─────────┘
```

---

## 4. Component Breakdown

### 4.1 Frontend (React)
- SPA for placing orders and viewing analytics
- Communicates via REST APIs
- JWT stored in localStorage/httpOnly cookie

### 4.2 API Gateway (Spring Boot)
- Single entry point for all client requests
- Responsibilities:
  - JWT validation
  - Rate limiting (token bucket)
  - Request routing
  - CORS handling

### 4.3 Order Service
- Core business logic
- Validates order request
- Persists order to PostgreSQL
- Publishes `OrderPlaced` event to message queue
- Returns orderId immediately (async processing)

### 4.4 Event Queue (Message Broker)
- Decouples Order Service from consumers
- Options: Redis Streams / RabbitMQ / Kafka
- Guarantees at-least-once delivery
- Dead Letter Queue (DLQ) for failed messages

### 4.5 Inventory Service
- Subscribes to `OrderPlaced` events
- Decrements product stock with optimistic locking
- Emits `InventoryUpdated` or `InventoryFailed` event
- Handles concurrent updates safely

### 4.6 Notification Service
- Subscribes to `InventoryUpdated` events
- Sends multi-channel notifications (Email, SMS, Push)
- Uses templates for message formatting
- Retry with exponential backoff on failure

### 4.7 Analytics Service
- Subscribes to all domain events
- Aggregates metrics in Redis (fast writes)
- Exposes dashboard data via REST API
- Tracks: orders/hour, revenue, top products, success rate

---

## 5. Data Flow

### 5.1 Order Placement Flow
```
Client → API Gateway → Order Service → PostgreSQL (persist)
                                      → Event Queue (publish OrderPlaced)
```

### 5.2 Event Processing Flow
```
Event Queue → Inventory Service → Update Stock → Emit InventoryUpdated
Event Queue → Notification Service → Send Email/SMS/Push
Event Queue → Analytics Service → Update Redis Counters
```

### 5.3 Failure Flow
```
Event Queue → Service (fails) → Retry (1, 2, 4s backoff)
                               → After 3 retries → Dead Letter Queue
                               → Circuit Breaker opens if threshold hit
```

---

## 6. Technology Decisions

| Decision                 | Choice            | Rationale                              |
|--------------------------|-------------------|----------------------------------------|
| Language                 | Java 17+          | Strong typing, Spring ecosystem        |
| Framework                | Spring Boot 3     | Production-ready, built-in resilience  |
| Database                 | PostgreSQL        | ACID, JSON support, mature             |
| Cache                    | Redis             | Sub-ms latency, pub/sub support        |
| Message Broker           | Redis Streams     | Sufficient for 5K/hr, simpler infra    |
| Containerization         | Docker + Compose  | Local dev parity, easy deployment      |
| Auth                     | JWT (jjwt)        | Stateless, scalable                    |
| Circuit Breaker          | Resilience4j      | Native Spring Boot integration         |

---

## 7. Scalability Strategy

| Tier              | Scaling Approach                         |
|-------------------|------------------------------------------|
| API Gateway       | Horizontal (stateless)                   |
| Order Service     | Horizontal (stateless, DB is bottleneck) |
| Event Queue       | Partition by orderId                     |
| Inventory Service | Single writer per product (optimistic lock) |
| Notification Svc  | Horizontal (independent per message)     |
| Analytics Service | Horizontal (Redis atomic increments)     |
| PostgreSQL        | Read replicas + connection pooling       |
| Redis             | Cluster mode for high throughput         |

---

## 8. Resilience Patterns

| Pattern              | Where Applied          | Configuration           |
|----------------------|------------------------|-------------------------|
| Circuit Breaker      | All outbound calls     | 5 failures → open 30s  |
| Retry                | Event consumers        | 3 attempts, exp backoff |
| Rate Limiting        | API Gateway            | 100 req/min per user   |
| Timeout              | All HTTP calls         | 5s timeout             |
| Dead Letter Queue    | Event Queue            | After max retries      |
| Idempotency          | All event handlers     | Event ID deduplication |
| Health Checks        | All services           | /actuator/health       |

---

## 9. Security Design

| Layer         | Mechanism                                |
|---------------|------------------------------------------|
| Transport     | HTTPS/TLS                                |
| Authentication| JWT tokens (24h expiry)                  |
| Authorization | Role-based (USER, ADMIN)                 |
| Passwords     | BCrypt hashing (strength 12)             |
| API Security  | Rate limiting + input validation         |
| Data          | Parameterized queries (no SQL injection) |

---

## 10. Deployment Architecture

```
┌─────────────────────────────────────────┐
│           Docker Compose                 │
├─────────────────────────────────────────┤
│  ┌─────────┐  ┌─────────┐  ┌────────┐  │
│  │ Order   │  │Inventory│  │Notif.  │  │
│  │ Service │  │ Service │  │Service │  │
│  └────┬────┘  └────┬────┘  └───┬────┘  │
│       │             │           │        │
│  ┌────▼─────────────▼───────────▼────┐  │
│  │            Redis                   │  │
│  └───────────────────────────────────┘  │
│  ┌───────────────────────────────────┐  │
│  │          PostgreSQL                │  │
│  └───────────────────────────────────┘  │
└─────────────────────────────────────────┘
```

---

## 11. Monitoring & Observability

| Aspect       | Tool / Approach                   |
|--------------|-----------------------------------|
| Health       | Spring Actuator `/health`         |
| Metrics      | Micrometer + Redis counters       |
| Logging      | Structured JSON logs (SLF4J)      |
| Tracing      | Correlation ID per request/event  |
| Alerting     | Log-based (threshold on error rate) |

---

## 12. Assumptions & Constraints

- Single Docker Compose deployment (no Kubernetes initially)
- Redis Streams is sufficient for 5,000 orders/hour
- No payment gateway integration (out of scope)
- Notifications are best-effort (no delivery guarantee)
- Analytics are eventually consistent (acceptable lag < 5s)
