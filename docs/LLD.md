# Low Level Design (LLD)

## Project: OrderFlow — Event-Driven Order Processing Platform

---

## 1. Package Structure

```
orderflow/
├── order-service/
│   └── src/main/java/com/orderflow/order/
│       ├── controller/
│       │   └── OrderController.java
│       ├── service/
│       │   └── OrderService.java
│       ├── repository/
│       │   └── OrderRepository.java
│       ├── model/
│       │   ├── Order.java
│       │   └── OrderStatus.java
│       ├── dto/
│       │   ├── OrderRequest.java
│       │   └── OrderResponse.java
│       ├── event/
│       │   ├── OrderEvent.java
│       │   └── EventPublisher.java
│       └── config/
│           └── RedisConfig.java
├── inventory-service/
│   └── src/main/java/com/orderflow/inventory/
│       ├── listener/
│       │   └── InventoryEventListener.java
│       ├── service/
│       │   └── InventoryService.java
│       ├── repository/
│       │   └── ProductRepository.java
│       └── model/
│           └── Product.java
├── notification-service/
│   └── src/main/java/com/orderflow/notification/
│       ├── listener/
│       │   └── NotificationEventListener.java
│       ├── service/
│       │   ├── EmailService.java
│       │   ├── SmsService.java
│       │   └── PushService.java
│       └── model/
│           └── NotificationTemplate.java
├── analytics-service/
│   └── src/main/java/com/orderflow/analytics/
│       ├── listener/
│       │   └── AnalyticsEventListener.java
│       ├── service/
│       │   └── AnalyticsService.java
│       └── controller/
│           └── AnalyticsController.java
└── auth-service/
    └── src/main/java/com/orderflow/auth/
        ├── controller/
        │   └── AuthController.java
        ├── service/
        │   └── AuthService.java
        ├── security/
        │   ├── JwtUtil.java
        │   └── SecurityConfig.java
        ├── model/
        │   └── User.java
        └── dto/
            ├── SignupRequest.java
            └── LoginResponse.java
```

---

## 2. Class Designs

### 2.1 Order Service

#### Order.java (Entity)
```java
@Entity
@Table(name = "orders")
public class Order {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String orderId;

    @Column(nullable = false)
    private Long userId;

    @Column(nullable = false)
    private Long productId;

    @Column(nullable = false)
    private Integer quantity;

    @Column(nullable = false)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    private OrderStatus status;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
```

#### OrderStatus.java (Enum)
```java
public enum OrderStatus {
    PLACED,
    INVENTORY_CONFIRMED,
    INVENTORY_FAILED,
    NOTIFIED,
    COMPLETED,
    FAILED
}
```

#### OrderRequest.java (DTO)
```java
public record OrderRequest(
    @NotNull Long userId,
    @NotNull Long productId,
    @NotNull @Min(1) Integer quantity
) {}
```

#### OrderResponse.java (DTO)
```java
public record OrderResponse(
    String orderId,
    OrderStatus status,
    LocalDateTime timestamp
) {}
```

#### OrderController.java
```java
@RestController
@RequestMapping("/orders")
public class OrderController {

    @PostMapping
    public ResponseEntity<OrderResponse> placeOrder(@Valid @RequestBody OrderRequest request);

    @GetMapping("/{id}")
    public ResponseEntity<OrderResponse> getOrder(@PathVariable String id);

    @GetMapping
    public ResponseEntity<Page<OrderResponse>> listOrders(
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    );
}
```

#### OrderService.java
```java
@Service
public class OrderService {

    public OrderResponse placeOrder(OrderRequest request) {
        // 1. Fetch product price
        // 2. Calculate amount = price × quantity
        // 3. Create Order entity (status = PLACED)
        // 4. Save to PostgreSQL
        // 5. Publish OrderPlaced event to Redis Stream
        // 6. Return OrderResponse
    }
}
```

#### EventPublisher.java
```java
@Component
public class EventPublisher {

    private final StringRedisTemplate redisTemplate;

    public void publish(String stream, OrderEvent event) {
        // Serialize event to JSON
        // Add to Redis Stream: XADD orderflow:events * payload <json>
    }
}
```

---

### 2.2 Inventory Service

#### Product.java (Entity)
```java
@Entity
@Table(name = "products")
public class Product {
    @Id
    private Long productId;
    private String name;
    private Integer stock;
    private BigDecimal price;

    @Version  // Optimistic locking
    private Long version;
}
```

#### InventoryEventListener.java
```java
@Component
public class InventoryEventListener {

    @StreamListener("orderflow:events")
    public void onOrderPlaced(OrderEvent event) {
        // 1. Find product by ID
        // 2. Check stock >= quantity
        // 3. If yes: decrement stock (optimistic lock), emit InventoryUpdated
        // 4. If no: emit InventoryFailed
        // 5. Retry on OptimisticLockException (up to 3 times)
    }
}
```

#### InventoryService.java
```java
@Service
public class InventoryService {

    @Transactional
    @Retryable(maxAttempts = 3, backoff = @Backoff(delay = 100, multiplier = 2))
    public void decrementStock(Long productId, int quantity) {
        Product product = productRepository.findById(productId)
            .orElseThrow(() -> new ProductNotFoundException(productId));

        if (product.getStock() < quantity) {
            throw new InsufficientStockException(productId, product.getStock(), quantity);
        }

        product.setStock(product.getStock() - quantity);
        productRepository.save(product);
    }
}
```

---

### 2.3 Notification Service

#### NotificationEventListener.java
```java
@Component
public class NotificationEventListener {

    @StreamListener("orderflow:inventory-events")
    @CircuitBreaker(name = "notification", fallbackMethod = "fallback")
    public void onInventoryUpdated(InventoryEvent event) {
        // 1. Fetch user details
        // 2. Send email (async)
        // 3. Send SMS (async)
        // 4. Send push notification (async)
    }

    public void fallback(InventoryEvent event, Throwable t) {
        // Log failure, event remains in stream for retry
    }
}
```

---

### 2.4 Analytics Service

#### AnalyticsService.java
```java
@Service
public class AnalyticsService {

    private final StringRedisTemplate redis;

    public void trackOrder(OrderEvent event) {
        String hourKey = "analytics:orders:" + currentHourBucket();
        redis.opsForValue().increment(hourKey);
        redis.opsForValue().increment("analytics:revenue", event.getAmount().longValue());
        redis.opsForZSet().incrementScore("analytics:top-products", 
            event.getProductId().toString(), 1);
    }

    public AnalyticsDashboard getDashboard() {
        // Read from Redis: orders/hour, revenue, top products, success rate
    }
}
```

---

### 2.5 Auth Service

#### JwtUtil.java
```java
@Component
public class JwtUtil {
    private static final long EXPIRATION = 86400000; // 24 hours

    public String generateToken(String email, String role);
    public String extractEmail(String token);
    public boolean validateToken(String token);
}
```

#### AuthService.java
```java
@Service
public class AuthService {

    public LoginResponse login(LoginRequest request) {
        // 1. Find user by email
        // 2. Verify password with BCrypt
        // 3. Generate JWT token
        // 4. Return token + user info
    }

    public void signup(SignupRequest request) {
        // 1. Check email not taken
        // 2. Hash password with BCrypt (strength 12)
        // 3. Save user
    }
}
```

---

## 3. Event Schema

### OrderPlaced Event
```json
{
  "eventId": "evt_uuid",
  "eventType": "ORDER_PLACED",
  "timestamp": "2026-06-23T10:00:00Z",
  "payload": {
    "orderId": "ORD123",
    "userId": 1,
    "productId": 101,
    "quantity": 2,
    "amount": 59.98
  }
}
```

### InventoryUpdated Event
```json
{
  "eventId": "evt_uuid",
  "eventType": "INVENTORY_UPDATED",
  "timestamp": "2026-06-23T10:00:01Z",
  "payload": {
    "orderId": "ORD123",
    "productId": 101,
    "remainingStock": 48
  }
}
```

### InventoryFailed Event
```json
{
  "eventId": "evt_uuid",
  "eventType": "INVENTORY_FAILED",
  "timestamp": "2026-06-23T10:00:01Z",
  "payload": {
    "orderId": "ORD123",
    "productId": 101,
    "reason": "INSUFFICIENT_STOCK"
  }
}
```

---

## 4. Database Schema (DDL)

```sql
-- Users Table
CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'USER',
    created_at TIMESTAMP DEFAULT NOW()
);

-- Products Table
CREATE TABLE products (
    product_id BIGSERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0,
    price DECIMAL(10,2) NOT NULL,
    version BIGINT DEFAULT 0
);

-- Orders Table
CREATE TABLE orders (
    order_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id BIGINT NOT NULL REFERENCES users(id),
    product_id BIGINT NOT NULL REFERENCES products(product_id),
    quantity INTEGER NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PLACED',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Events Table (Outbox Pattern)
CREATE TABLE events (
    event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(order_id),
    event_type VARCHAR(50) NOT NULL,
    payload JSONB NOT NULL,
    status VARCHAR(20) DEFAULT 'PENDING',
    created_at TIMESTAMP DEFAULT NOW(),
    processed_at TIMESTAMP
);

-- Indexes
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX idx_events_status ON events(status);
CREATE INDEX idx_events_order_id ON events(order_id);
CREATE INDEX idx_products_stock ON products(product_id, stock);
```

---

## 5. API Detailed Design

### POST /orders — Place Order

**Flow:**
```
Request → Validate → Fetch Product Price → Calculate Amount
        → Save Order (PLACED) → Publish Event → Return Response
```

**Error Codes:**
| Code | Scenario                    |
|------|-----------------------------|
| 400  | Invalid input               |
| 401  | Unauthorized (no/bad JWT)   |
| 404  | Product not found           |
| 409  | Insufficient stock          |
| 429  | Rate limit exceeded         |
| 500  | Internal server error       |

**Rate Limit:** 100 requests/minute per user

---

### GET /analytics — Dashboard

**Response:**
```json
{
  "ordersThisHour": 142,
  "revenueToday": 8540.50,
  "topProducts": [
    {"productId": 101, "name": "Widget A", "orderCount": 45},
    {"productId": 205, "name": "Gadget B", "orderCount": 38}
  ],
  "successRate": 97.2
}
```

---

## 6. Configuration

### application.yml (Order Service)
```yaml
spring:
  datasource:
    url: jdbc:postgresql://postgres:5432/orderflow
    username: ${DB_USER}
    password: ${DB_PASSWORD}
  redis:
    host: redis
    port: 6379

resilience4j:
  circuitbreaker:
    instances:
      default:
        failure-rate-threshold: 50
        wait-duration-in-open-state: 30s
        sliding-window-size: 10
  retry:
    instances:
      default:
        max-attempts: 3
        wait-duration: 1s
        exponential-backoff-multiplier: 2

rate-limiter:
  requests-per-minute: 100
```

---

## 7. Error Handling Strategy

| Layer       | Pattern                              |
|-------------|--------------------------------------|
| Controller  | @ControllerAdvice + GlobalExceptionHandler |
| Service     | Custom exceptions (typed)            |
| Events      | Retry → DLQ → Alert                 |
| External    | Circuit Breaker + Timeout            |

### GlobalExceptionHandler.java
```java
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ProductNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleNotFound(ProductNotFoundException ex) {
        return ResponseEntity.status(404)
            .body(new ErrorResponse("NOT_FOUND", ex.getMessage()));
    }

    @ExceptionHandler(InsufficientStockException.class)
    public ResponseEntity<ErrorResponse> handleConflict(InsufficientStockException ex) {
        return ResponseEntity.status(409)
            .body(new ErrorResponse("INSUFFICIENT_STOCK", ex.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidation(MethodArgumentNotValidException ex) {
        return ResponseEntity.status(400)
            .body(new ErrorResponse("VALIDATION_ERROR", extractFieldErrors(ex)));
    }
}
```

---

## 8. Redis Key Design

| Key Pattern                        | Type      | Purpose                 | TTL     |
|------------------------------------|-----------|-------------------------|---------|
| `analytics:orders:{hour_bucket}`   | String    | Orders per hour counter | 48h     |
| `analytics:revenue`               | String    | Total revenue counter   | None    |
| `analytics:top-products`          | Sorted Set| Product order counts    | None    |
| `cache:product:{id}`              | Hash      | Product cache           | 5min    |
| `cache:order:{id}`                | Hash      | Order cache             | 10min   |
| `ratelimit:{userId}:{minute}`     | String    | Rate limit counter      | 60s     |
| `orderflow:events`                | Stream    | Event stream            | None    |
| `orderflow:inventory-events`      | Stream    | Inventory event stream  | None    |

---

## 9. Docker Compose Design

```yaml
services:
  order-service:
    build: ./order-service
    ports: ["8081:8080"]
    depends_on: [postgres, redis]
    environment:
      - DB_USER=orderflow
      - DB_PASSWORD=${DB_PASSWORD}

  inventory-service:
    build: ./inventory-service
    depends_on: [postgres, redis]

  notification-service:
    build: ./notification-service
    depends_on: [redis]

  analytics-service:
    build: ./analytics-service
    ports: ["8084:8080"]
    depends_on: [redis]

  postgres:
    image: postgres:16
    environment:
      POSTGRES_DB: orderflow
      POSTGRES_USER: orderflow
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - pgdata:/var/lib/postgresql/data
    ports: ["5432:5432"]

  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]

volumes:
  pgdata:
```

---

## 10. Testing Strategy

| Level        | Tool           | Scope                          |
|--------------|----------------|--------------------------------|
| Unit         | JUnit 5 + Mockito | Service logic, utilities    |
| Integration  | Testcontainers | DB + Redis with real containers |
| API          | MockMvc        | Controller endpoints           |
| Event        | Embedded Redis | Event publish/consume          |
