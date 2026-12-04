# Logs and metrics

**Last exercised:** 4 December 2026, for the readings in [evidence](../evidence/README.md): no `ERROR` entries in
the log group, and the dashboard figures for 06:00 to 08:00 UTC.

## Without AWS access

The interface at <https://app.ju25.uk/> (Observability view) shows what the running task measures itself:
requests by status class, latency percentiles, probes seen, heap and container memory. These reset when the task
restarts. Raw form:

```bash
curl -s https://app.ju25.uk/api/runtime | python3 -m json.tool
```

## Logs (needs AWS access)

Logs are JSON in ECS format, kept for 7 days.

```bash
aws logs tail /ecs/container-delivery-platform --region ap-south-2 --since 1h
aws logs tail /ecs/container-delivery-platform --region ap-south-2 --since 1h --filter-pattern '"ERROR"'
```

Each request is logged as `GET /path status duration`. Health probes are not logged, to keep the volume down.

## Metrics (needs AWS access)

CloudWatch → Dashboards → `container-delivery-platform`, region `ap-south-2`: CPU and memory of the service,
requests, target response time, 5xx from the service and from the load balancer, healthy target count.

Telling causes apart:

| You see | Likely meaning |
|---|---|
| 5xx from the load balancer, none from the target | No healthy task: stopped, starting or failing |
| 5xx from the target | The application returned them: read the logs |
| Memory rising towards 100% | Heap pressure; the JVM exits on out-of-memory and ECS replaces the task |
| CPU at 100% briefly | JVM start-up on 0.25 vCPU; normal during a release |

There are no alarms. That is a known limitation ([limitations](../limitations.md)).
