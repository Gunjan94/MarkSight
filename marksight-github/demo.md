# Project Atlas — Technical Design Document

> **Status:** Draft v2.1 | **Author:** Engineering Team | **Last Updated:** June 2026

---

## Executive Summary

Project Atlas is a next-generation **distributed data platform** designed to handle real-time analytics at scale. This document outlines the technical architecture, key design decisions, and implementation roadmap.

Key objectives:
- Process **10M+ events/second** with sub-100ms latency
- Support horizontal scaling across 3+ regions
- Maintain 99.99% uptime SLA

---

## Table of Contents

The sidebar TOC is auto-generated from headings in this document. Click any heading to jump directly to that section.

---

## Architecture Overview

### System Components

The platform consists of five core services:

| Service | Responsibility | Technology | SLA |
|---------|---------------|-----------|-----|
| Ingestion Gateway | Event intake & validation | Rust + Tokio | 99.99% |
| Stream Processor | Real-time transformations | Apache Flink | 99.95% |
| Storage Layer | Persistent data store | ClickHouse + S3 | 99.99% |
| Query Engine | Analytics API | Go + gRPC | 99.9% |
| Control Plane | Orchestration & config | Kotlin + K8s | 99.9% |

### Data Flow Diagram

```
graph TD
    A[Client SDKs] -->|HTTPS/gRPC| B[Ingestion Gateway]
    B -->|Kafka| C[Stream Processor]
    C -->|Batch Write| D[ClickHouse]
    C -->|Real-time| E[Redis Cache]
    D --> F[Query Engine]
    E --> F
    F -->|REST/GraphQL| G[Dashboard UI]
```

### Sequence: Event Processing

```
Client -> Gateway: POST /events (batch)
Gateway -> Gateway: Validate schema
Gateway -> Kafka: Publish (partitioned)
Gateway --> Client: 202 Accepted
Kafka -> Processor: Consume batch
Processor -> Processor: Transform & enrich
Processor -> Storage: Write (columnar)
Storage --> Processor: ACK
```

---

## Implementation Details

### Ingestion Gateway (Rust)

The gateway handles all incoming events with zero-copy deserialization:

```rust
use tokio::net::TcpListener;
use serde::Deserialize;

#[derive(Deserialize)]
struct Event {
    id: String,
    timestamp: u64,
    event_type: String,
    payload: serde_json::Value,
}

async fn handle_batch(events: Vec<Event>) -> Result<Response, Error> {
    // Validate schema
    let validated = events.iter()
        .filter(|e| schema_registry.validate(e))
        .collect::<Vec<_>>();
    
    // Partition by event_type for optimal Kafka throughput
    let partitions = partition_events(&validated);
    
    // Async publish to Kafka
    let futures: Vec<_> = partitions.iter()
        .map(|(key, batch)| producer.send(key, batch))
        .collect();
    
    join_all(futures).await?;
    
    Ok(Response::accepted(validated.len()))
}
```

### Query Engine (Go)

```go
package query

import (
    "context"
    "time"
)

// TimeseriesQuery represents an analytics query with aggregation
type TimeseriesQuery struct {
    Metric     string        `json:"metric"`
    Dimensions []string      `json:"dimensions"`
    Filters    []Filter      `json:"filters"`
    Interval   time.Duration `json:"interval"`
    Range      TimeRange     `json:"range"`
}

func (q *TimeseriesQuery) Execute(ctx context.Context) (*Result, error) {
    // Build optimized ClickHouse SQL
    sql := q.buildSQL()
    
    // Check cache first (Redis)
    if cached, ok := cache.Get(q.CacheKey()); ok {
        return cached, nil
    }
    
    // Execute with timeout
    rows, err := db.QueryContext(ctx, sql)
    if err != nil {
        return nil, fmt.Errorf("query failed: %w", err)
    }
    defer rows.Close()
    
    return marshal(rows)
}
```

### Configuration (YAML)

```yaml
# atlas-config.yaml
ingestion:
  port: 8443
  tls: true
  max_batch_size: 10000
  timeout_ms: 5000
  
kafka:
  brokers:
    - kafka-1.internal:9092
    - kafka-2.internal:9092
    - kafka-3.internal:9092
  topic_prefix: "atlas."
  replication_factor: 3

storage:
  clickhouse:
    cluster: "atlas_prod"
    shards: 12
    replicas: 3
  s3:
    bucket: "atlas-cold-storage"
    region: "us-west-2"
```

---

## Performance Metrics

### Latency Formula

End-to-end latency is calculated as:

$$L_{total} = L_{network} + L_{validation} + L_{kafka} + L_{processing} + L_{write}$$

Where the p99 targets are:

$$L_{p99} \leq 100ms \quad \text{for} \quad throughput \leq 10^7 \text{ events/s}$$

### Throughput Scaling

The system scales linearly with partition count:

$$T_{max} = n_{partitions} \times r_{per\_partition}$$

Given $r_{per\_partition} \approx 50,000$ events/s, achieving $10M$ events/s requires:

$$n_{partitions} = \frac{10^7}{5 \times 10^4} = 200 \text{ partitions}$$

### Inline Math Examples

Each event has an average size of $\bar{s} = 1.2\text{KB}$, giving a daily storage requirement of $10^7 \times 86400 \times 1.2\text{KB} \approx 1\text{PB/day}$ before compression.

---

## Project Roadmap

### Phase 1: Foundation ✅
- [x] Core ingestion gateway
- [x] Kafka cluster setup (12 brokers)
- [x] ClickHouse schema design
- [x] Basic query API
- [x] CI/CD pipeline

### Phase 2: Scale (In Progress)
- [x] Auto-scaling stream processors
- [x] Multi-region replication
- [ ] Cold storage tiering (S3)
- [ ] Schema evolution support
- [ ] Rate limiting per tenant

### Phase 3: Intelligence (Planned)
- [ ] Anomaly detection pipeline
- [ ] Predictive auto-scaling
- [ ] Natural language query interface
- [ ] Custom alerting rules engine
- [ ] Data lineage tracking

---

## Risk Assessment

> ⚠️ **Critical Risk:** Kafka partition rebalancing during peak traffic can cause 2-5s latency spikes. Mitigation: sticky partition assignment + cooperative rebalancing protocol.

> 💡 **Note:** ClickHouse MergeTree tables require careful consideration of partition keys. Over-partitioning degrades query performance significantly.

### Risk Matrix

| Risk | Probability | Impact | Mitigation |
|------|:-----------:|:------:|-----------|
| Kafka rebalance storms | Medium | High | Sticky partitions, gradual rollouts |
| ClickHouse OOM on large queries | Low | Critical | Query governors, memory limits |
| Cross-region latency | High | Medium | Edge caching, read replicas |
| Schema incompatibility | Medium | High | Schema registry, backward compat |
| Key person dependency | High | Medium | Documentation, pair programming |

---

## API Reference

### POST `/api/v1/events`

Accepts a batch of events:

```json
{
  "events": [
    {
      "id": "evt_abc123",
      "timestamp": 1719705600000,
      "type": "page_view",
      "properties": {
        "url": "/dashboard",
        "duration_ms": 1250,
        "user_segment": "enterprise"
      }
    }
  ],
  "metadata": {
    "sdk_version": "2.1.0",
    "source": "web"
  }
}
```

### Response Codes

| Code | Meaning |
|------|---------|
| `202` | Accepted — events queued for processing |
| `400` | Validation error — check `errors` array |
| `429` | Rate limited — retry after `Retry-After` header |
| `503` | Service overloaded — back off exponentially |

---

## Decision Log

### Why Rust for Ingestion?

**Decision:** Use Rust over Go/Java for the ingestion gateway.

**Rationale:**
1. Zero-cost abstractions for protocol parsing
2. Predictable latency (no GC pauses)
3. Memory safety without runtime overhead
4. Tokio async runtime handles 100K+ concurrent connections

**Trade-offs:**
- Steeper learning curve for team
- Slower iteration speed vs. Go
- Smaller ecosystem for some libraries

---

## References

- [ClickHouse Documentation](https://clickhouse.com/docs)
- [Kafka Best Practices](https://kafka.apache.org/documentation/)
- [Designing Data-Intensive Applications](https://dataintensive.net/) — Martin Kleppmann
- Internal: [Atlas Architecture ADR-001](https://wiki.internal/atlas/adr-001)

---

*Document rendered with [MarkSight](https://github.com/example/marksight) — see markdown clearly.*
