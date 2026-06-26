# OrderFlow — Technology Deep Dive & Learning Guide

This document explains **every technology and pattern** used in OrderFlow, from fundamentals to how they're applied in our codebase.

---

## 1. Docker — Containerization

### What is Docker?
Docker packages your application + its dependencies into a lightweight, portable **container** that runs identically on any machine. No more "works on my machine" problems.

### Key Concepts

| Concept | What it is | Analogy |
|---------|-----------|---------|
| **Image** | Read-only blueprint of your app | Recipe |
| **Container** | Running instance of an image | The cooked dish |
| **Dockerfile** | Instructions to build an image | The recipe steps |
| **Volume** | Persistent storage outside container | External hard drive |
| **Network** | Communication channel between containers | Phone line |

### Our Dockerfile Explained

```dockerfile
# Base image — minimal JRE (Alpine Linux = ~50MB vs ~400MB full Ubuntu)
FROM eclipse-temurin:17-jre-alpine

# Set working directory inside the container
WORKDIR /app

# Copy the built JAR from your machine into the container
COPY target/*.jar app.jar

# Tell Docker this container listens on port 8080
EXPOSE 8080

# Command to run when container starts
ENTRYPOINT ["java", "-jar", "app.jar"]
```

**Why `jre-alpine` not `jdk`?** In production you only *run* code, you don't *compile*. JRE is smaller, less attack surface.

### Docker Compose — Multi-Container Orchestration

Docker Compose defines and runs multiple containers as a single unit.

```yaml
services:
  postgres:                          # Service name (also its hostname on the network)
    image: postgres:16-alpine        # Pre-built image from Docker Hub
    environment:                     # Environment variables = configuration
      POSTGRES_DB: orderflow
    ports:
      - "5432:5432"                  # host:container — access from your machine
    volumes:
      - pgdata:/var/lib/postgresql/data   # Named volume = data survives container restart
    healthcheck:                     # Docker checks if service is ready
      test: ["CMD-SHELL", "pg_isready -U orderflow"]
      interval: 5s

  order-service:
    build: ./order-service           # Build from local Dockerfile
    depends_on:
      postgres:
        condition: service_healthy   # Wait until postgres healthcheck passes
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://postgres:5432/orderflow
      # "postgres" here = the service name above (Docker DNS resolution)
```

### Essential Docker Commands

```bash
# Build and start all services in background
docker compose up -d --build

# View running containers
docker compose ps

# View logs (follow mode)
docker compose logs -f order-service

# Stop everything
docker compose down

# Stop and DELETE all data (volumes)
docker compose down -v

# Rebuild a single service
docker compose up -d --build order-service

# Execute a command inside a running container
docker exec -it orderflow-postgres-1 psql -U orderflow

# Check resource usage
docker stats
```

### Docker Networking (How Services Talk)

```
┌─────────────────────────────────────────────────┐
│          Docker Compose Network (bridge)          │
│                                                   │
│  order-service ──→ postgres:5432  (by service name)
│  order-service ──→ redis:6379    (by service name)
│  inventory-service ──→ redis:6379                 │
│                                                   │
│  From YOUR machine: localhost:8081 → order-service│
└─────────────────────────────────────────────────┘
```

Containers talk to each other using **service names** as hostnames. Docker's internal DNS resolves them.

---

## 2. Redis Streams — Event-Driven Messaging

### What is Redis?
An in-memory data structure store. Think of it as a super-fast database that lives in RAM.

### Redis as a Message Broker (Streams)

Redis Streams is like a **log file** that multiple consumers can read from independently.

```
Producer (Order Service)
    │
    │  XADD orderflow:events * payload "{...}"
    ▼
┌──────────────────────────────────────────────┐
│  Redis Stream: orderflow:events               │
│                                               │
│  ID: 1687000001-0  payload: {OrderPlaced...}  │
│  ID: 1687000002-0  payload: {OrderPlaced...}  │
│  ID: 1687000003-0  payload: {OrderPlaced...}  │
└──────┬──────────────┬────────────────┬───────┘
       │              │                │
  Consumer Group   Consumer Group   Consumer Group
  "inventory-grp"  "notif-grp"     "analytics-grp"
       │              │                │
       ▼              ▼                ▼
  Inventory Svc   Notification Svc  Analytics Svc
```

### Why Consumer Groups?

Without groups: If one consumer reads a message, it's gone for others.
With groups: **Each group gets its own independent cursor**. All groups see all messages.

```
Message "Order #123 placed"
  → inventory-group reads it → decrements stock
  → notification-group reads it → sends email
  → analytics-group reads it → increments counter
```

### Our Implementation

**Publishing (Order Service):**
```java
// XADD = add to stream. Returns a unique ID for the message.
StringRecord record = StringRecord.of(Map.of("payload", jsonPayload))
    .withStreamKey("orderflow:events");
redisTemplate.opsForStream().add(record);
```

**Consuming (Inventory Service):**
```java
// Create a consumer group (once, on startup)
redisTemplate.opsForStream().createGroup("orderflow:events", ReadOffset.from("0"), "inventory-group");

// Poll for new messages (runs every 1 second via @Scheduled)
List<MapRecord<...>> records = redisTemplate.opsForStream().read(
    Consumer.from("inventory-group", "consumer-1"),    // Which group + consumer name
    StreamReadOptions.empty().count(10).block(500ms),  // Read up to 10, wait 500ms
    StreamOffset.create("orderflow:events", ReadOffset.lastConsumed())  // From where I left off
);

// After processing, acknowledge (mark as done)
redisTemplate.opsForStream().acknowledge("orderflow:events", "inventory-group", record.getId());
```

### Redis vs Kafka vs RabbitMQ

| Feature | Redis Streams | Kafka | RabbitMQ             |
|---------|--------------|-------|----------------------|
| Throughput | ~100K msg/s | ~1M msg/s | ~50K msg/s           |
| Persistence | Optional | Always | Optional             |
| Consumer Groups | ✅ | ✅ | ✅ (queues)           |
| Complexity | Low | High | Medium               |
| When to use | <100K/s, already have Redis | Massive scale, event sourcing | Complex routing, RPC |

**We chose Redis Streams** because: already using Redis for caching, 5K orders/hour is trivial, simpler operations.

---

## 3. JWT (JSON Web Tokens) — Stateless Authentication

### The Problem with Sessions
Traditional: Server stores session in memory → Can't scale horizontally (sticky sessions needed).

### How JWT Works

```
Client                          Server
  │                               │
  │  POST /auth/login             │
  │  {email, password}            │
  │──────────────────────────────→│
  │                               │ Verify password
  │                               │ Generate JWT:
  │                               │   Header.Payload.Signature
  │  {token: "eyJhbG..."}         │
  │←──────────────────────────────│
  │                               │
  │  GET /orders                  │
  │  Authorization: Bearer eyJ... │
  │──────────────────────────────→│
  │                               │ Verify signature (no DB call!)
  │                               │ Extract userId from token
  │  {orders: [...]}              │
  │←──────────────────────────────│
```

### JWT Structure

```
eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyQHRlc3QuY29tIiwidXNlcklkIjoxfQ.abc123signature

Header (Base64)          Payload (Base64)                    Signature
{"alg":"HS256"}          {"sub":"user@test.com",             HMAC-SHA256(
                          "userId":1,                          header + "." + payload,
                          "role":"USER",                       secret_key
                          "exp":1687000000}                  )
```

### Why It's Secure
- The **signature** is created with a secret key only the server knows
- If anyone modifies the payload, the signature won't match → rejected
- **Stateless**: server doesn't store anything, just verifies the signature

### Our Implementation

```java
// Generate token (on login)
Jwts.builder()
    .subject(email)              // Who this token belongs to
    .claim("userId", userId)     // Custom data
    .claim("role", role)
    .expiration(new Date(now + 24_HOURS))  // Auto-expires
    .signWith(secretKey)         // Sign with HMAC-SHA256
    .compact();

// Verify token (on every request via filter)
Claims claims = Jwts.parser()
    .verifyWith(secretKey)       // Same key used to sign
    .build()
    .parseSignedClaims(token)
    .getPayload();
// If signature is invalid → throws exception → 401 Unauthorized
```

---

## 4. Spring Boot — Framework Concepts

### Dependency Injection (DI)

Instead of creating dependencies yourself, Spring creates and wires them:

```java
// BAD — tight coupling, hard to test
public class OrderService {
    private OrderRepository repo = new OrderRepositoryImpl();  // Hard-coded
}

// GOOD — Spring injects via constructor
public class OrderService {
    private final OrderRepository repo;

    public OrderService(OrderRepository repo) {  // Spring provides this
        this.repo = repo;
    }
}
```

### Key Annotations

| Annotation | Purpose |
|-----------|---------|
| `@SpringBootApplication` | Entry point, enables auto-configuration |
| `@RestController` | This class handles HTTP requests |
| `@Service` | Business logic layer |
| `@Repository` | Data access layer |
| `@Component` | Generic Spring-managed bean |
| `@Bean` | Method that produces a Spring-managed object |
| `@Transactional` | Wrap method in a database transaction |
| `@Value("${key}")` | Inject value from application.yml |

### Application Layers (Clean Architecture)

```
Controller (HTTP) → Service (Business Logic) → Repository (Database)
     ↕                      ↕                         ↕
   DTOs               Domain Models              Entities/SQL
```

**Rules:**
- Controllers never touch the database directly
- Services don't know about HTTP (no Request/Response objects)
- Repository only does data access, no business logic

---

## 5. PostgreSQL — Relational Database

### Why PostgreSQL?
- ACID transactions (data consistency guaranteed)
- JSON support (JSONB column for flexible event payloads)
- Mature, battle-tested, free

### Our Schema Design Decisions

**UUIDs for Order IDs (not auto-increment):**
```sql
order_id UUID PRIMARY KEY DEFAULT gen_random_uuid()
```
Why? In distributed systems, auto-increment requires coordination. UUIDs are globally unique without a central authority.

**Optimistic Locking (version column):**
```sql
CREATE TABLE products (
    product_id BIGSERIAL PRIMARY KEY,
    stock INTEGER NOT NULL,
    version BIGINT DEFAULT 0       -- ← This enables optimistic locking
);
```

How it works:
```
Thread A: SELECT stock, version FROM products WHERE id=1  → stock=50, version=3
Thread B: SELECT stock, version FROM products WHERE id=1  → stock=50, version=3

Thread A: UPDATE products SET stock=48, version=4 WHERE id=1 AND version=3  → ✅ Success
Thread B: UPDATE products SET stock=49, version=4 WHERE id=1 AND version=3  → ❌ Fails! (version is now 4)
Thread B: Retry... SELECT again → stock=48, version=4 → UPDATE with version=4 → ✅
```

**Indexes:**
```sql
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_created_at ON orders(created_at DESC);
```
Without index: full table scan (O(n)). With index: B-tree lookup (O(log n)).

---

## 6. Event-Driven Architecture

### Synchronous vs Asynchronous

**Synchronous (without events):**
```
POST /orders → Save Order → Decrement Stock → Send Email → Send SMS → Update Analytics → Return
                                                                                    ↑
                                                              Total time: 2000ms (everything sequential)
```

**Asynchronous (our approach):**
```
POST /orders → Save Order → Publish Event → Return (< 100ms)
                                    ↓
                        [Happens in background]
                        ├─→ Inventory: decrement stock
                        ├─→ Notification: send email/sms
                        └─→ Analytics: update counters
```

### Benefits
| Aspect | Sync | Event-Driven |
|--------|------|--------------|
| Response time | Sum of all operations | Only order save + publish |
| Coupling | All services must be up | Services work independently |
| Failure isolation | One failure = entire request fails | One failure doesn't affect others |
| Scalability | Scale everything together | Scale each service independently |

### Eventual Consistency

**Trade-off:** After placing an order, the inventory/analytics may not update *instantly*. There's a brief delay (typically <2 seconds).

This is acceptable for most operations. You wouldn't cancel an order because analytics took 1 second to update.

---

## 7. Resilience Patterns

### Circuit Breaker

Prevents cascading failures when a downstream service is down.

```
States:
  CLOSED (normal) → requests go through
      ↓ (5 failures in 10 requests)
  OPEN → requests fail immediately (don't even try)
      ↓ (after 30 seconds)
  HALF-OPEN → allow 1 request through as a probe
      ↓ (if probe succeeds → CLOSED, if fails → OPEN)
```

**Real-world analogy:** If a restaurant's kitchen catches fire, you don't keep sending orders. You wait until the fire is out (circuit open), then send one test order (half-open) before resuming.

### Retry with Exponential Backoff

```
Attempt 1: fails → wait 100ms
Attempt 2: fails → wait 200ms (×2)
Attempt 3: fails → wait 400ms (×2)
Give up → send to Dead Letter Queue
```

**Why exponential?** If a service is overloaded, hammering it with retries makes it worse. Backing off gives it time to recover.

### Rate Limiting

```
User makes request #101 in the same minute
    → Check Redis: INCR ratelimit:{userId}:{minute}
    → count = 101 > limit(100)
    → Return 429 Too Many Requests
```

Protects against:
- Abusive clients
- DDoS attacks
- Runaway scripts/bots

### Idempotency

Processing the same event twice should produce the same result:

```
Event: "Decrement stock by 2 for order ORD-123"

First time:  stock goes 50 → 48  ✅
Second time: Check "did I already process ORD-123?" → Yes → Skip  ✅
```

---

## 8. Security — BCrypt Password Hashing

### Why Not Store Plain Passwords?

If database is breached:
- Plain text: Attacker has everyone's password
- Hashed (BCrypt): Attacker has unusable gibberish

### How BCrypt Works

```
Input:  "password123"
Output: "$2a$12$LJ3m4ov9Rk6X6BzF8YF3..eVQf7YW6s5hGkI7X2E8J3MbN0K1R5Gy"
         ↑     ↑
         │     └─ Cost factor (12 = 2^12 = 4096 iterations)
         └─ Algorithm identifier

Key property: Same input → DIFFERENT output each time (random salt)
Verification: BCrypt.verify("password123", storedHash) → true/false
```

**Cost factor 12** means each hash takes ~250ms to compute. An attacker brute-forcing 1 billion passwords would need ~8 years.

---

## 9. Redis — Caching & Data Structures

### Data Structures We Use

| Structure | Use Case | Commands |
|-----------|----------|----------|
| **String** | Counters (orders/hour, revenue) | `INCR`, `INCRBY`, `GET` |
| **Sorted Set** | Top products ranking | `ZINCRBY`, `ZREVRANGE` |
| **Stream** | Event messaging | `XADD`, `XREAD`, `XACK` |
| **String + TTL** | Rate limiting | `INCR` + `EXPIRE 60` |

### Why Redis is Fast
- **In-memory**: RAM access = ~100ns vs Disk = ~10ms (100,000× faster)
- **Single-threaded**: No lock contention
- **Optimized data structures**: Skip lists, hash tables

---

## 10. Spring Data JPA — Object-Relational Mapping

### Entity = Java Class ↔ Database Table

```java
@Entity                          // This class maps to a table
@Table(name = "orders")          // Table name (optional if class name matches)
public class Order {

    @Id                          // Primary key
    @GeneratedValue              // Auto-generated
    private UUID orderId;

    @Column(nullable = false)    // NOT NULL constraint
    private Long userId;

    @Enumerated(EnumType.STRING) // Store enum as text, not number
    private OrderStatus status;
}
```

### Repository = Auto-generated SQL

```java
public interface OrderRepository extends JpaRepository<Order, UUID> {
    // Spring generates: SELECT * FROM orders WHERE order_id = ?
    // Already provided: findById, save, delete, findAll
}
```

You write zero SQL for basic CRUD. Spring generates it from method names.

---

## 11. Records (Java 17) — Immutable DTOs

```java
// Old way — 40 lines of boilerplate
public class OrderRequest {
    private Long userId;
    private Long productId;
    // constructor, getters, equals, hashCode, toString...
}

// Record — 3 lines, immutable, auto-generates everything
public record OrderRequest(
    @NotNull Long userId,
    @NotNull Long productId,
    @NotNull @Min(1) Integer quantity
) {}
```

Records are:
- **Immutable** (fields are final)
- **Transparent** (all fields are in the constructor)
- Auto-generate: `equals()`, `hashCode()`, `toString()`, getters

---

## 12. Learning Path — What to Study Next

### Week 1: Docker Mastery
- [ ] Run `docker compose up -d` for OrderFlow
- [ ] Inspect logs: `docker compose logs -f`
- [ ] Enter a container: `docker exec -it <container> sh`
- [ ] Check PostgreSQL data: `docker exec -it orderflow-postgres-1 psql -U orderflow -c "SELECT * FROM products;"`

### Week 2: Test the Event Flow
- [ ] Signup → Login → Place Order via curl
- [ ] Watch Redis Stream: `docker exec -it orderflow-redis-1 redis-cli XRANGE orderflow:events - +`
- [ ] Check inventory updated: `psql` → `SELECT stock FROM products;`
- [ ] Check analytics: `curl http://localhost:8084/analytics`

### Week 3: Break Things (Learn Failure Modes)
- [ ] Stop inventory service: `docker compose stop inventory-service`
- [ ] Place an order — what happens to the event?
- [ ] Restart inventory: does it process missed events? (Yes — consumer groups!)
- [ ] Try ordering more than available stock

### Week 4: Add Features
- [ ] Add rate limiting (Redis counter + filter)
- [ ] Add circuit breaker (Resilience4j)
- [ ] Add a Dead Letter Queue for failed events
- [ ] Add Swagger/OpenAPI documentation

---

## 13. Common Commands Reference

```bash
# ─── Docker ───
docker compose up -d --build     # Start everything
docker compose down              # Stop everything
docker compose logs -f <service> # Follow logs
docker compose restart <service> # Restart one service
docker exec -it <container> sh   # Shell into container

# ─── Redis CLI ───
docker exec -it orderflow-redis-1 redis-cli
> XRANGE orderflow:events - +           # View all events in stream
> XINFO GROUPS orderflow:events         # View consumer groups
> GET analytics:revenue                  # Check revenue counter
> ZREVRANGE analytics:top-products 0 4 WITHSCORES  # Top 5 products

# ─── PostgreSQL ───
docker exec -it orderflow-postgres-1 psql -U orderflow
> SELECT * FROM orders ORDER BY created_at DESC LIMIT 5;
> SELECT product_id, stock FROM products;
> SELECT * FROM events WHERE status = 'PENDING';

# ─── Maven ───
mvn clean package -DskipTests    # Build JAR
mvn test                         # Run tests
mvn spring-boot:run              # Run locally (without Docker)

# ─── Curl Testing ───
# Signup
curl -s -X POST http://localhost:8085/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"pass123"}' | jq

# Login (save token)
TOKEN=$(curl -s -X POST http://localhost:8085/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"pass123"}' | jq -r '.token')

# Place order
curl -s -X POST http://localhost:8081/orders \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"userId":1,"productId":1,"quantity":2}' | jq

# Dashboard
curl -s http://localhost:8084/analytics | jq
```
