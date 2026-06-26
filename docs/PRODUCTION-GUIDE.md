# Production Deployment Guide

## OrderFlow — From Local Docker to Production

---

## Current State (Local)

```
Your Laptop
├── Finch/Docker Compose
│   ├── PostgreSQL container (data in local volume)
│   ├── Redis container (data in memory)
│   └── 5 Java service containers
└── React dev server (localhost:3000)
```

**Problems with this in production:**
- Laptop shuts down = app is down
- No backups
- No HTTPS
- No domain name
- Single machine = no redundancy
- Secrets hardcoded in docker-compose.yml

---

## Production Architecture

```
                    Internet
                       │
                  ┌────▼────┐
                  │ Cloudflare│  ← CDN + DDoS protection
                  │   / DNS  │
                  └────┬────┘
                       │
              ┌────────▼────────┐
              │   Load Balancer  │  ← AWS ALB / Nginx
              │   (HTTPS/TLS)   │
              └───┬────────┬───┘
                  │        │
         ┌────────▼──┐  ┌──▼────────┐
         │  Server 1  │  │  Server 2  │  ← Horizontal scaling
         │ (services) │  │ (services) │
         └─────┬──────┘  └──────┬─────┘
               │                │
        ┌──────▼────────────────▼──────┐
        │     Managed Database          │  ← AWS RDS / Railway Postgres
        │     (auto-backup, replicas)   │
        └───────────────────────────────┘
        ┌───────────────────────────────┐
        │     Managed Redis             │  ← AWS ElastiCache / Upstash
        │     (persistent, clustered)   │
        └───────────────────────────────┘
```

---

## What Changes for Production

### 1. Database — Use Managed Postgres

| Local | Production |
|-------|-----------|
| Docker container | AWS RDS / Railway / Supabase / Neon |
| No backups | Auto daily backups, point-in-time recovery |
| Single instance | Read replicas for scaling |
| Plain password | IAM auth / SSL required |

**Change:** Just the connection URL
```yaml
# application-prod.yml
spring:
  datasource:
    url: ${DATABASE_URL}  # e.g., jdbc:postgresql://db.railway.app:5432/orderflow
    username: ${DB_USER}
    password: ${DB_PASSWORD}
```

### 2. Redis — Use Managed Redis

| Local | Production |
|-------|-----------|
| Docker container (no persistence) | AWS ElastiCache / Upstash / Redis Cloud |
| Data lost on restart | Persistence enabled (AOF/RDB) |
| Single node | Cluster mode for HA |

### 3. Secrets — Use Environment Variables (NEVER in code)

| Local | Production |
|-------|-----------|
| Hardcoded in docker-compose.yml | AWS Secrets Manager / Vault / Railway secrets |
| JWT secret in plain text | Rotated, stored in secret manager |
| DB password visible | Only injected at runtime |

### 4. HTTPS — TLS Termination

| Local | Production |
|-------|-----------|
| HTTP (localhost) | HTTPS with TLS certificate |
| No domain | yourdomain.com |
| No CDN | Cloudflare / CloudFront for static assets |

### 5. Frontend — Static Hosting

| Local | Production |
|-------|-----------|
| `npm start` (dev server) | `npm run build` → deploy to Vercel / Netlify / S3+CloudFront |
| Unoptimized | Minified, gzipped, cached |

### 6. Container Deployment

| Local | Production Options |
|-------|-------------------|
| Docker Compose | AWS ECS / Kubernetes / Railway / Render |
| Single machine | Multiple instances, auto-scaling |
| Manual restart | Health checks + auto-restart |

---

## Free/Cheap Production Deployment Options

### Option A: Railway.app (Easiest, ~$5/month)
```
Railway
├── PostgreSQL (managed, auto-backup)
├── Redis (managed)
├── auth-service (from Dockerfile)
├── order-service (from Dockerfile)
├── inventory-service (from Dockerfile)
├── notification-service (from Dockerfile)
└── analytics-service (from Dockerfile)

Frontend: Vercel (free for React)
```

### Option B: AWS Free Tier
```
AWS
├── RDS PostgreSQL (750 hrs/month free for 12 months)
├── ElastiCache Redis (750 hrs/month free)
├── ECS Fargate (limited free tier)
└── ALB Load Balancer

Frontend: S3 + CloudFront
```

### Option C: VPS (DigitalOcean $12/month)
```
Single VPS (4GB RAM)
├── Docker Compose (same as local!)
├── Nginx reverse proxy (HTTPS with Let's Encrypt)
├── PostgreSQL in Docker (with volume backups)
└── Redis in Docker

Frontend: Same VPS behind Nginx
```

---

## Production Checklist

### Security
- [ ] HTTPS everywhere (TLS 1.3)
- [ ] JWT secret → Secret Manager (minimum 256-bit, rotated quarterly)
- [ ] DB password → Secret Manager
- [ ] Rate limiting enabled (already done ✅)
- [ ] CORS restricted to your domain only (not localhost)
- [ ] Input validation on all endpoints (already done ✅)
- [ ] SQL injection prevention (JPA parameterized queries ✅)
- [ ] Dependency vulnerability scan (`mvn dependency-check:check`)

### Reliability
- [ ] Health checks on all services (already done ✅)
- [ ] Circuit breaker on external calls (already done ✅)
- [ ] DLQ for failed events (already done ✅)
- [ ] Database connection pooling (HikariCP, default in Spring Boot ✅)
- [ ] Graceful shutdown (`server.shutdown=graceful`)
- [ ] Zero-downtime deploys (rolling update strategy)

### Monitoring
- [ ] Centralized logging (ELK Stack / CloudWatch / Datadog)
- [ ] Correlation IDs for request tracing (already done ✅)
- [ ] Metrics dashboard (Grafana + Prometheus)
- [ ] Alerting on error rate spikes
- [ ] Uptime monitoring (UptimeRobot / Pingdom)

### Performance
- [ ] Database indexing (already done ✅)
- [ ] Redis caching for hot data (product prices)
- [ ] Connection pooling tuned (max pool size = 20)
- [ ] JVM memory tuned (`-Xmx512m` per service)
- [ ] Gzip compression enabled
- [ ] CDN for frontend static assets

### Backup & Recovery
- [ ] Database: Auto daily backups + point-in-time recovery
- [ ] Redis: AOF persistence enabled
- [ ] Disaster recovery plan (RTO < 1hr, RPO < 5min)
- [ ] Test restoring from backup monthly

### CI/CD Pipeline
```
Code Push → GitHub Actions / Jenkins
    │
    ├── Run tests (mvn test)
    ├── Build JARs
    ├── Build Docker images
    ├── Push to container registry (ECR / Docker Hub)
    ├── Deploy to staging
    ├── Run smoke tests
    └── Deploy to production (rolling update)
```

---

## What We Already Have (Production-Ready Patterns)

| Pattern | Status | Production impact |
|---------|--------|-------------------|
| Stateless services | ✅ | Can scale horizontally |
| JWT auth | ✅ | No session storage needed |
| Event-driven | ✅ | Services fail independently |
| Optimistic locking | ✅ | No overselling under load |
| Rate limiting | ✅ | Prevents abuse |
| Circuit breaker | ✅ | Prevents cascade failures |
| Retry + backoff | ✅ | Handles transient failures |
| Dead Letter Queue | ✅ | No silent data loss |
| Health checks | ✅ | Auto-restart unhealthy containers |
| Correlation IDs | ✅ | Debug issues across services |
| Containerized | ✅ | Deploy anywhere |
| DB indexes | ✅ | Fast queries at scale |

---

## The 3 Gaps to Close for Real Production

1. **Managed infrastructure** — Replace Docker Postgres/Redis with cloud-managed (Railway, AWS RDS, etc.)
2. **HTTPS + domain** — Add TLS termination with a real certificate
3. **CI/CD** — Automate build → test → deploy pipeline

Everything else (the code, architecture, patterns) is already production-grade.
