# Architecture Diagram

## OrderFlow — System Architecture

```mermaid
graph TB
    %% Client Layer
    subgraph Client["Client Layer"]
        UI[React UI<br/>SPA]
    end

    %% API Layer
    subgraph Gateway["API Gateway Layer"]
        AG[API Gateway<br/>Rate Limiting + JWT Auth]
    end

    %% Service Layer
    subgraph Services["Microservices Layer"]
        AS[Auth Service<br/>JWT + BCrypt]
        OS[Order Service<br/>Core Business Logic]
        IS[Inventory Service<br/>Stock Management]
        NS[Notification Service<br/>Email / SMS / Push]
        ANS[Analytics Service<br/>Real-time Metrics]
    end

    %% Event Layer
    subgraph Messaging["Event Layer"]
        EQ[Redis Streams<br/>Event Queue]
        DLQ[Dead Letter Queue<br/>Failed Events]
    end

    %% Data Layer
    subgraph Data["Data Layer"]
        PG[(PostgreSQL<br/>Orders, Users, Products)]
        RD[(Redis<br/>Cache + Analytics)]
    end

    %% Connections
    UI -->|HTTPS| AG
    AG -->|Route| AS
    AG -->|Route| OS
    AG -->|Route| ANS

    OS -->|Read/Write| PG
    OS -->|Publish Event| EQ
    AS -->|Read/Write| PG

    EQ -->|Subscribe| IS
    EQ -->|Subscribe| NS
    EQ -->|Subscribe| ANS
    EQ -->|Failed| DLQ

    IS -->|Update Stock| PG
    IS -->|Publish Event| EQ
    NS -->|Read User| PG
    ANS -->|Increment| RD

    OS -->|Cache| RD

    %% Styling
    classDef client fill:#4CAF50,color:#fff
    classDef gateway fill:#FF9800,color:#fff
    classDef service fill:#2196F3,color:#fff
    classDef messaging fill:#9C27B0,color:#fff
    classDef data fill:#607D8B,color:#fff

    class UI client
    class AG gateway
    class AS,OS,IS,NS,ANS service
    class EQ,DLQ messaging
    class PG,RD data
```

---

## Component Communication Matrix

| From               | To                  | Protocol       | Pattern      |
|--------------------|---------------------|----------------|--------------|
| React UI           | API Gateway         | HTTPS (REST)   | Synchronous  |
| API Gateway        | Auth Service        | HTTP (internal)| Synchronous  |
| API Gateway        | Order Service       | HTTP (internal)| Synchronous  |
| Order Service      | PostgreSQL          | TCP (JDBC)     | Synchronous  |
| Order Service      | Redis Streams       | TCP (RESP)     | Async Publish|
| Redis Streams      | Inventory Service   | TCP (RESP)     | Async Subscribe|
| Redis Streams      | Notification Service| TCP (RESP)     | Async Subscribe|
| Redis Streams      | Analytics Service   | TCP (RESP)     | Async Subscribe|
| Inventory Service  | PostgreSQL          | TCP (JDBC)     | Synchronous  |
| Analytics Service  | Redis               | TCP (RESP)     | Synchronous  |

---

## Deployment View (Docker Compose)

```mermaid
graph LR
    subgraph Docker["Docker Compose Network"]
        subgraph App["Application Containers"]
            OS_C[order-service<br/>:8081]
            IS_C[inventory-service<br/>:8082]
            NS_C[notification-service<br/>:8083]
            ANS_C[analytics-service<br/>:8084]
            AUTH_C[auth-service<br/>:8085]
        end

        subgraph Infra["Infrastructure Containers"]
            PG_C[(postgres:16<br/>:5432)]
            RD_C[(redis:7<br/>:6379)]
        end
    end

    OS_C --> PG_C
    OS_C --> RD_C
    IS_C --> PG_C
    IS_C --> RD_C
    NS_C --> RD_C
    ANS_C --> RD_C
    AUTH_C --> PG_C
```

---

## Resilience Architecture

```mermaid
graph TD
    REQ[Incoming Request] --> RL{Rate Limiter<br/>100 req/min}
    RL -->|Pass| CB{Circuit Breaker}
    RL -->|Reject| R429[429 Too Many Requests]

    CB -->|Closed| SVC[Service Logic]
    CB -->|Open| R503[503 Service Unavailable]

    SVC -->|Success| RES[Response 200]
    SVC -->|Failure| RETRY{Retry<br/>3 attempts}

    RETRY -->|Success| RES
    RETRY -->|Exhausted| DLQ2[Dead Letter Queue]
    DLQ2 --> ALERT[Alert / Manual Review]
```

---

## Key Architecture Decisions

| Decision                    | Rationale                                                    |
|-----------------------------|--------------------------------------------------------------|
| Event-driven over sync      | Decouples services, improves fault isolation                 |
| Redis Streams over Kafka    | Simpler ops for 5K/hr scale, already using Redis for cache   |
| Outbox pattern for events   | Ensures DB write + event publish are atomic                  |
| UUID for order IDs          | No coordination needed for ID generation                     |
| Single DB, multiple schemas | Simpler ops initially; can split later if needed             |
