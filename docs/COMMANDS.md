# Finch / Docker Commands Reference

## Quick Reference

### Starting the Full Stack
```bash
cd ~/OrderFlow

# Build all JARs first
mvn -f auth-service/pom.xml clean package -DskipTests
mvn -f order-service/pom.xml clean package -DskipTests
mvn -f inventory-service/pom.xml clean package -DskipTests
mvn -f notification-service/pom.xml clean package -DskipTests
mvn -f analytics-service/pom.xml clean package -DskipTests

# Start everything
finch compose up -d --build
```

### Stopping
```bash
finch compose down          # Stop all containers (keeps data in volumes)
finch compose down -v       # Stop + DELETE all data (fresh start)
```

---

## Rebuilding a Single Service (After Code Changes)

```bash
# Step 1: Rebuild the JAR
cd ~/OrderFlow/<service-name>
mvn clean package -DskipTests

# Step 2: Stop + remove old container
finch compose stop <service-name>
finch compose rm -f <service-name>

# Step 3: Rebuild image WITHOUT cache (ensures new JAR is used)
finch build --no-cache -t orderflow-<service-name> ./<service-name>

# Step 4: Start fresh container
finch compose up -d <service-name>
```

### Why `--no-cache`?
Docker/Finch uses **layer caching**. Each Dockerfile instruction is a layer:
```
Layer 1: FROM eclipse-temurin:17-jre     ← cached (base image didn't change)
Layer 2: WORKDIR /app                     ← cached (same command)
Layer 3: COPY target/*.jar app.jar        ← MIGHT BE CACHED even if JAR changed!
```
Finch checks if the `COPY` instruction changed, but sometimes the file hash check fails.
`--no-cache` forces every layer to rebuild — guarantees the fresh JAR is used.

---

## Monitoring & Debugging

### View Container Status
```bash
finch compose ps
```
Output:
```
NAME                              STATUS     PORTS
orderflow-postgres-1              running    0.0.0.0:5432->5432/tcp
orderflow-redis-1                 running    0.0.0.0:6379->6379/tcp
orderflow-auth-service-1          running    0.0.0.0:8085->8080/tcp
orderflow-order-service-1         running    0.0.0.0:8081->8080/tcp
orderflow-inventory-service-1     running    0.0.0.0:8082->8080/tcp
orderflow-notification-service-1  running    0.0.0.0:8083->8080/tcp
orderflow-analytics-service-1     running    0.0.0.0:8084->8080/tcp
```

### View Logs
```bash
# All services
finch compose logs

# Follow one service's logs (live)
finch compose logs -f order-service

# Last 50 lines only
finch compose logs --tail 50 inventory-service
```

### Shell Into a Container
```bash
# Into Postgres
finch exec -it orderflow-postgres-1 psql -U orderflow

# Into Redis
finch exec -it orderflow-redis-1 redis-cli

# Into a Java service
finch exec -it orderflow-order-service-1 sh
```

### Health Checks
```bash
curl http://localhost:8081/actuator/health   # Order Service
curl http://localhost:8082/actuator/health   # Inventory Service
curl http://localhost:8083/actuator/health   # Notification Service
curl http://localhost:8084/actuator/health   # Analytics Service
curl http://localhost:8085/actuator/health   # Auth Service
```

---

## Database Commands

```bash
# Connect to Postgres
finch exec -it orderflow-postgres-1 psql -U orderflow

# Quick queries without entering psql
finch exec -it orderflow-postgres-1 psql -U orderflow -c "SELECT * FROM orders;"
finch exec -it orderflow-postgres-1 psql -U orderflow -c "SELECT product_id, name, stock FROM products;"
finch exec -it orderflow-postgres-1 psql -U orderflow -c "SELECT id, email, role FROM users;"
finch exec -it orderflow-postgres-1 psql -U orderflow -c "SELECT * FROM events;"
```

---

## Redis Commands

```bash
# Connect to Redis CLI
finch exec -it orderflow-redis-1 redis-cli

# View all events in the stream
finch exec -it orderflow-redis-1 redis-cli XRANGE orderflow:events - +

# View consumer groups (who's reading events)
finch exec -it orderflow-redis-1 redis-cli XINFO GROUPS orderflow:events

# View analytics data
finch exec -it orderflow-redis-1 redis-cli GET analytics:revenue
finch exec -it orderflow-redis-1 redis-cli GET analytics:total-orders
finch exec -it orderflow-redis-1 redis-cli ZREVRANGE analytics:top-products 0 4 WITHSCORES

# View Dead Letter Queue
finch exec -it orderflow-redis-1 redis-cli XRANGE orderflow:dlq:inventory - +

# View rate limit keys
finch exec -it orderflow-redis-1 redis-cli KEYS "ratelimit:*"
```

---

## API Testing (curl)

```bash
# ─── AUTH ───
# Signup
curl -s -X POST http://localhost:8085/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"pass123"}'

# Login (save token)
TOKEN=$(curl -s -X POST http://localhost:8085/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"pass123"}' | grep -o '"token":"[^"]*"' | cut -d'"' -f4)

echo $TOKEN   # Verify token was captured

# ─── ORDERS ───
# Place order (requires JWT)
curl -s -X POST http://localhost:8081/orders \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"userId":1,"productId":1,"quantity":2}'

# Get order by ID
curl -s http://localhost:8081/orders/<order-id> \
  -H "Authorization: Bearer $TOKEN"

# ─── ANALYTICS ───
curl -s http://localhost:8084/analytics
curl -s http://localhost:8084/pipeline/status

# ─── SWAGGER UI ───
# Open in browser:
# http://localhost:8081/swagger-ui/index.html  (Order Service)
# http://localhost:8085/swagger-ui/index.html  (Auth Service)
```

---

## Troubleshooting

### Container won't start
```bash
finch compose logs <service-name>    # Check for errors
```

### Port already in use
```bash
finch compose down                   # Stop everything
lsof -i :8081                        # Find what's using the port (macOS)
netstat -ano | findstr :8081         # Windows equivalent
```

### Database connection refused
```bash
# Is Postgres running?
finch compose ps | grep postgres

# Can you connect?
finch exec -it orderflow-postgres-1 pg_isready -U orderflow
```

### Events not being processed
```bash
# Check if stream exists
finch exec -it orderflow-redis-1 redis-cli EXISTS orderflow:events

# Check consumer group lag
finch exec -it orderflow-redis-1 redis-cli XINFO GROUPS orderflow:events

# Check DLQ for failed events
finch exec -it orderflow-redis-1 redis-cli XLEN orderflow:dlq:inventory
```

### Full reset (start from scratch)
```bash
finch compose down -v    # -v removes volumes (deletes all DB data)
finch compose up -d --build
```

---

## Windows (when you switch machines)

Same commands, just replace `finch` with `docker` if using Docker Desktop:
```bash
docker compose up -d --build
docker compose logs -f order-service
docker exec -it orderflow-postgres-1 psql -U orderflow
```

Everything else (paths, endpoints, configs) stays identical.
