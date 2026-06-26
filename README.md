# OrderFlow — Event-Driven Order Processing Platform

## Architecture

```
React UI → API Gateway → Order Service → Redis Streams → [Inventory | Notification | Analytics]
                                              ↓
                                         PostgreSQL
```

## Quick Start

### Prerequisites
- Java 17+
- Maven 3.8+
- Docker & Docker Compose

### Build & Run

```bash
# Build all services
cd OrderFlow
mvn -f auth-service/pom.xml clean package -DskipTests
mvn -f order-service/pom.xml clean package -DskipTests
mvn -f inventory-service/pom.xml clean package -DskipTests
mvn -f notification-service/pom.xml clean package -DskipTests
mvn -f analytics-service/pom.xml clean package -DskipTests

# Start everything
docker compose up -d --build
```

### Services

| Service       | Port | Endpoints                        |
|---------------|------|----------------------------------|
| Auth          | 8085 | POST /auth/signup, POST /auth/login |
| Order         | 8081 | POST /orders, GET /orders/{id}   |
| Inventory     | 8082 | (event consumer)                 |
| Notification  | 8083 | (event consumer)                 |
| Analytics     | 8084 | GET /analytics                   |

## API Usage

### 1. Signup
```bash
curl -X POST http://localhost:8085/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"user@test.com","password":"password123"}'
```

### 2. Login
```bash
curl -X POST http://localhost:8085/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"user@test.com","password":"password123"}'
```

### 3. Place Order (use token from login)
```bash
curl -X POST http://localhost:8081/orders \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <TOKEN>" \
  -d '{"userId":1,"productId":1,"quantity":2}'
```

### 4. Get Analytics
```bash
curl http://localhost:8084/analytics
```

## Event Flow

```
POST /orders → Order saved → OrderPlaced event published to Redis Stream
                                    ↓
                    ┌────────────────┼────────────────┐
                    ▼                ▼                ▼
            Inventory Service  Notification Svc  Analytics Service
            (decrement stock)  (email/sms/push)  (Redis counters)
```

## Tech Stack

- **Java 17** + **Spring Boot 3.3**
- **PostgreSQL 16** — Orders, Users, Products
- **Redis 7** — Event streaming (Redis Streams) + Analytics cache
- **Docker Compose** — Orchestration
- **JWT (jjwt 0.12)** — Stateless auth
- **Optimistic Locking** — Inventory concurrency

## Design Docs

See `/docs` for full documentation:
- `BRD.md` — Business Requirements
- `HLD.md` — High Level Design
- `LLD.md` — Low Level Design
- `ERD.md` — Entity Relationship Diagram
- `architecture.md` — System Architecture Diagrams
- `sequence-diagram.md` — Interaction Flows
