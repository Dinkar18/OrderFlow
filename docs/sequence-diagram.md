# Sequence Diagrams

## OrderFlow — Key Interaction Flows

---

## 1. Order Placement (Happy Path)

```mermaid
sequenceDiagram
    participant C as Client (React)
    participant AG as API Gateway
    participant OS as Order Service
    participant PG as PostgreSQL
    participant RD as Redis Streams
    participant IS as Inventory Service
    participant NS as Notification Service
    participant AN as Analytics Service

    C->>AG: POST /orders {userId, productId, quantity}
    AG->>AG: Validate JWT + Rate Limit Check
    AG->>OS: Forward Request

    OS->>PG: SELECT price FROM products WHERE product_id = ?
    PG-->>OS: price = 29.99

    OS->>PG: INSERT INTO orders (status = PLACED)
    PG-->>OS: order_id = ORD123

    OS->>RD: XADD orderflow:events {OrderPlaced}
    RD-->>OS: ACK

    OS-->>AG: 201 {orderId: "ORD123", status: "PLACED"}
    AG-->>C: 201 Created

    Note over RD,AN: Async Event Processing

    RD->>IS: OrderPlaced event
    IS->>PG: UPDATE products SET stock = stock - 2 WHERE product_id = 101
    PG-->>IS: Updated (version check OK)
    IS->>RD: XADD orderflow:inventory-events {InventoryUpdated}

    RD->>NS: InventoryUpdated event
    NS->>NS: Send Email + SMS + Push
    NS->>RD: XADD orderflow:notification-events {NotificationSent}

    RD->>AN: OrderPlaced event
    AN->>RD: INCR analytics:orders:hour_bucket
    AN->>RD: INCRBY analytics:revenue 59.98
    AN->>RD: ZINCRBY analytics:top-products 101 1
```

---

## 2. User Authentication (Signup + Login)

```mermaid
sequenceDiagram
    participant C as Client
    participant AG as API Gateway
    participant AS as Auth Service
    participant PG as PostgreSQL

    Note over C,PG: Signup Flow
    C->>AG: POST /auth/signup {email, password}
    AG->>AS: Forward
    AS->>PG: SELECT * FROM users WHERE email = ?
    PG-->>AS: null (not found)
    AS->>AS: Hash password (BCrypt, strength 12)
    AS->>PG: INSERT INTO users (email, password, role)
    PG-->>AS: id = 1
    AS-->>AG: 201 {message: "User registered"}
    AG-->>C: 201 Created

    Note over C,PG: Login Flow
    C->>AG: POST /auth/login {email, password}
    AG->>AS: Forward
    AS->>PG: SELECT * FROM users WHERE email = ?
    PG-->>AS: User{id, email, hashedPassword, role}
    AS->>AS: BCrypt.verify(password, hashedPassword)
    AS->>AS: Generate JWT (24h expiry)
    AS-->>AG: 200 {token: "eyJ...", email, role}
    AG-->>C: 200 OK
```

---

## 3. Insufficient Stock (Failure Path)

```mermaid
sequenceDiagram
    participant C as Client
    participant OS as Order Service
    participant PG as PostgreSQL
    participant RD as Redis Streams
    participant IS as Inventory Service

    C->>OS: POST /orders {productId: 101, quantity: 100}
    OS->>PG: INSERT INTO orders (status = PLACED)
    PG-->>OS: order_id = ORD456
    OS->>RD: XADD {OrderPlaced, qty: 100}
    OS-->>C: 201 {orderId: "ORD456", status: "PLACED"}

    RD->>IS: OrderPlaced event
    IS->>PG: SELECT stock FROM products WHERE product_id = 101
    PG-->>IS: stock = 5

    Note over IS: stock(5) < quantity(100) → INSUFFICIENT

    IS->>RD: XADD {InventoryFailed, reason: INSUFFICIENT_STOCK}
    IS->>PG: UPDATE orders SET status = 'INVENTORY_FAILED' WHERE order_id = 'ORD456'
```

---

## 4. Retry with Exponential Backoff

```mermaid
sequenceDiagram
    participant RD as Redis Streams
    participant IS as Inventory Service
    participant PG as PostgreSQL

    RD->>IS: OrderPlaced event
    IS->>PG: UPDATE stock (attempt 1)
    PG-->>IS: OptimisticLockException

    Note over IS: Wait 100ms (backoff)

    IS->>PG: UPDATE stock (attempt 2)
    PG-->>IS: OptimisticLockException

    Note over IS: Wait 200ms (backoff × 2)

    IS->>PG: UPDATE stock (attempt 3)
    PG-->>IS: Success

    IS->>RD: XADD {InventoryUpdated}
```

---

## 5. Circuit Breaker (Notification Failure)

```mermaid
sequenceDiagram
    participant RD as Redis Streams
    participant NS as Notification Service
    participant EXT as External Email API

    Note over NS: Circuit Breaker: CLOSED

    RD->>NS: InventoryUpdated event #1
    NS->>EXT: Send email
    EXT-->>NS: 500 Error
    Note over NS: Failure count: 1/5

    RD->>NS: InventoryUpdated event #2
    NS->>EXT: Send email
    EXT-->>NS: 500 Error
    Note over NS: Failure count: 5/5

    Note over NS: Circuit Breaker: OPEN

    RD->>NS: InventoryUpdated event #3
    NS-->>NS: Fallback (log + skip, event stays in stream)
    Note over NS: Returns immediately, no call to EXT

    Note over NS: After 30s → HALF-OPEN

    RD->>NS: InventoryUpdated event #4
    NS->>EXT: Send email (probe)
    EXT-->>NS: 200 OK
    Note over NS: Circuit Breaker: CLOSED
```

---

## 6. Rate Limiting

```mermaid
sequenceDiagram
    participant C as Client
    participant AG as API Gateway
    participant RD as Redis

    C->>AG: POST /orders (request #101 this minute)
    AG->>RD: GET ratelimit:{userId}:{minute}
    RD-->>AG: count = 100

    Note over AG: 100 >= limit(100) → REJECTED

    AG-->>C: 429 Too Many Requests<br/>{error: "Rate limit exceeded", retryAfter: 42}
```

---

## Summary of Flows

| # | Flow                     | Trigger           | Key Outcome              |
|---|--------------------------|-------------------|--------------------------|
| 1 | Order Placement          | POST /orders      | Async event cascade      |
| 2 | Authentication           | POST /auth/*      | JWT token issued         |
| 3 | Insufficient Stock       | Low inventory     | Order marked FAILED      |
| 4 | Retry + Backoff          | Optimistic lock   | Succeeds after retry     |
| 5 | Circuit Breaker          | Downstream outage | Graceful degradation     |
| 6 | Rate Limiting            | Excess requests   | 429 with retry-after     |
