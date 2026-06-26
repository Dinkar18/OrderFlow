# Entity Relationship Diagram (ERD)

## OrderFlow Database Schema

```mermaid
erDiagram
    USERS {
        bigint id PK
        varchar email UK
        varchar password
        varchar role
        timestamp created_at
    }

    PRODUCTS {
        bigint product_id PK
        varchar name
        integer stock
        decimal price
        bigint version
    }

    ORDERS {
        uuid order_id PK
        bigint user_id FK
        bigint product_id FK
        integer quantity
        decimal amount
        varchar status
        timestamp created_at
        timestamp updated_at
    }

    EVENTS {
        uuid event_id PK
        uuid order_id FK
        varchar event_type
        jsonb payload
        varchar status
        timestamp created_at
        timestamp processed_at
    }

    USERS ||--o{ ORDERS : "places"
    PRODUCTS ||--o{ ORDERS : "ordered in"
    ORDERS ||--o{ EVENTS : "generates"
```

---

## Relationships

| Relationship         | Type        | Description                          |
|----------------------|-------------|--------------------------------------|
| Users → Orders       | One-to-Many | A user can place many orders         |
| Products → Orders    | One-to-Many | A product can appear in many orders  |
| Orders → Events      | One-to-Many | An order generates multiple events   |

---

## Indexes

| Table    | Index Name              | Columns              | Purpose                    |
|----------|-------------------------|----------------------|----------------------------|
| Orders   | idx_orders_user_id      | user_id              | Fast user order lookup     |
| Orders   | idx_orders_status       | status               | Filter by order status     |
| Orders   | idx_orders_created_at   | created_at DESC      | Recent orders pagination   |
| Events   | idx_events_status       | status               | Find pending events        |
| Events   | idx_events_order_id     | order_id             | Events for an order        |
| Products | idx_products_stock      | product_id, stock    | Stock availability check   |

---

## Notes

- `ORDERS.order_id` uses UUID (`gen_random_uuid()`) for distributed-friendly IDs
- `PRODUCTS.version` enables optimistic locking for concurrent stock updates
- `EVENTS.payload` is JSONB for flexible event data storage (outbox pattern)
- `EVENTS.status` tracks: PENDING → PUBLISHED → PROCESSED / FAILED
