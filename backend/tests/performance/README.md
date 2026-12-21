# Availability Performance Testing

## 1. Requirement Traceability

- **Test ID:** NFR3-T01
- **Requirement:** NFR3
- **Related functional requirement:** FR3
- **Related user story:** US01
- **Test type:** Load testing

### Performance Requirement

At least 95% of availability requests must complete within one second under 50 concurrent users.

## 2. Test Objective

Verify the response time of the availability REST API under concurrent user requests using the actual PostgreSQL database.

### Endpoint Under Test

`GET /api/services/:id/slots?date=YYYY-MM-DD`

## 3. Test Environment

| Property | Value |
|---|---|
| Execution date | December 1, 2026 |
| Operating system | Windows |
| Processor | AMD Ryzen 7 170 with Radeon Graphics |
| Node.js version | v26.13.1 |
| Database | PostgreSQL |
| Server | Localhost, port 3000 |
| Test tool | Native Node.js |
| Services | Beard Trim and Haircut |
| Appointment date | 2026-12-10 |

## 4. Test Configuration

| Parameter | Value |
|---|---|
| Concurrent simulated users | 50 |
| Requests per user | 20 |
| Requests per run | 1,000 |
| Number of runs | 4 |
| Total measured requests | 4,000 |
| Response time threshold | 1,000 ms |
| Required percentage within threshold | 95% |
| Additional error criterion | Zero failed requests |
| Request timeout | 10,000 ms |

Each simulated user executes sequential requests while all 50 user tasks run concurrently.

Preflight requests verify the availability of the test data and warm up the endpoint. These requests are excluded from the measured results.

## 5. Preconditions

- PostgreSQL is running.
- The QuickBook database schema has been initialized.
- The authentication and services development seed scripts have been executed.
- Beard Trim and Haircut have available future appointment slots for the selected test date.
- The backend server is running on port 3000.

## 6. Execution Instructions

From the backend directory, build and start the application:

```bash
npm run build
npm start
```

In a separate terminal, from the backend directory:

```bash
node tests/performance/availability-load.mjs 2026-12-10
```

Repeat the command sequentially to reproduce the measurements.

If the original appointment date is no longer in the future, prepare equivalent future appointment data and supply the corresponding date.

## 7. Actual Results

All four runs were executed on December 1, 2026.

| Metric | Run 1 | Run 2 | Run 3 | Run 4 |
|---|---:|---:|---:|---:|
| Total requests | 1000 | 1000 | 1000 | 1000 |
| Successful requests | 1000 | 1000 | 1000 | 1000 |
| Failed requests | 0 | 0 | 0 | 0 |
| Minimum (ms) | 1.42 | 0.72 | 4.53 | 8.46 |
| Average (ms) | 22.31 | 20.44 | 18.50 | 19.18 |
| Median (ms) | 17.46 | 16.81 | 16.80 | 16.39 |
| P95 (ms) | 56.93 | 40.09 | 35.15 | 41.51 |
| Maximum (ms) | 170.30 | 216.38 | 51.22 | 69.26 |
| Requests within 1000 ms | 1000 | 1000 | 1000 | 1000 |
| Within target (%) | 100 | 100 | 100 | 100 |
| Total duration (s) | 0.46 | 0.43 | 0.38 | 0.40 |
| Requests per second | 2161.41 | 2338.41 | 2608.13 | 2524.84 |
| Result | PASS | PASS | PASS | PASS |

## 8. Overall Results

- Total measured requests: 4,000
- Successful requests: 4,000
- Failed requests: 0
- Requests completed within one second: 4,000
- Percentage within target: 100%
- Overall average response time: approximately 20.11 ms
- Worst observed per-run P95: 56.93 ms
- Maximum observed response time: 216.38 ms

## 9. Performance-Oriented Implementation

The availability repository uses:

- Parameterized SQL queries.
- Service ID and date-range filtering.
- A composite index on service ID and start time.
- A partial unique index on reserved booking slots.
- Database-side filtering of reserved and past appointment slots.
- PostgreSQL connection pooling.
- Selection of only the required database columns.

No additional caching or performance-related dependencies were introduced.

## 10. Conclusion

**NFR3-T01: PASS**

All four performance test runs satisfied the NFR3 requirement under the tested local conditions.

100% of the 4,000 measured availability requests completed successfully within one second under a workload of 50 concurrent simulated users.

No additional performance optimization is required based on these results.

## 11. Limitations

The test was executed locally using a small development dataset and a closed-loop simulated workload.

The results do not establish production-scale performance or performance under different hardware, network conditions, database sizes or mixed workloads.

The test should be repeated after final module integration.

## 12. AI Assistance

ChatGPT assisted in drafting the performance test implementation and organizing the performance documentation. All reported measurements were obtained from actual local test execution.

## 13. Post-Integration Performance Verification

### Objective

Repeat NFR3-T01 after integrating the customer booking management module to verify that the availability endpoint continues to satisfy NFR3.

### Test Conditions

- Execution date: December 1, 2026.
- Node.js version: v26.13.1.
- PostgreSQL version: 19.0.
- Services: Beard Trim and Haircut.
- Appointment date: 2026-12-10.
- Concurrent simulated users: 50.
- Requests per user: 20.
- Number of measured runs: 4.
- Total measured requests: 4,000.
- Response time threshold: 1,000 ms.
- Required percentage within threshold: 95%.
- Additional error criterion: Zero failed requests.

The existing performance test script was reused without modification.

### Preflight Verification

The initial preflight attempts identified that the Beard Trim appointment was reserved by a PENDING booking. The availability API correctly returned an empty slots array.

The development test booking was cancelled through the customer booking interface, restoring the appointment's availability.

The unsuccessful preflight attempts were excluded from the measured performance results because the concurrent workload had not started.

### Actual Results

| Metric | Run 1 | Run 2 | Run 3 | Run 4 |
|---|---:|---:|---:|---:|
| Total requests | 1000 | 1000 | 1000 | 1000 |
| Successful requests | 1000 | 1000 | 1000 | 1000 |
| Failed requests | 0 | 0 | 0 | 0 |
| Minimum (ms) | 1.10 | 8.03 | 6.85 | 7.20 |
| Average (ms) | 25.40 | 16.81 | 17.51 | 14.59 |
| Median (ms) | 20.33 | 14.55 | 14.19 | 13.31 |
| P95 (ms) | 62.77 | 35.40 | 41.17 | 32.26 |
| Maximum (ms) | 233.11 | 43.16 | 57.60 | 40.19 |
| Requests within 1000 ms | 1000 | 1000 | 1000 | 1000 |
| Within target (%) | 100 | 100 | 100 | 100 |
| Total duration (s) | 0.52 | 0.35 | 0.36 | 0.30 |
| Requests per second | 1910.65 | 2880.45 | 2763.69 | 3314.53 |
| Result | PASS | PASS | PASS | PASS |

### Baseline Comparison

| Metric | Before Integration | After Integration |
|---|---:|---:|
| Measured requests | 4000 | 4000 |
| Failed requests | 0 | 0 |
| Requests within target | 100% | 100% |
| Overall average (ms) | 20.11 | 18.58 |
| Worst per-run P95 (ms) | 56.93 | 62.77 |
| Maximum (ms) | 216.38 | 233.11 |
| NFR3 result | PASS | PASS |

The worst per-run P95 is the highest P95 observed across the four runs, not a combined percentile.

### Conclusion

**Post-integration NFR3-T01: PASS**

All 4,000 post-integration availability requests completed successfully within one second under a workload of 50 concurrent simulated users.

Across the baseline and post-integration measurements, all 8,000 measured requests satisfied the response time threshold with zero failed requests.

No additional performance optimization is required based on the observed results.

### Limitations

The measurements were obtained locally using a small development dataset and a closed-loop simulated workload.

The test measures availability requests rather than simultaneous booking writes, staff operations or notification delivery.

The observed differences between baseline and post-integration measurements do not establish a causal performance improvement.

The results do not establish production-scale performance. Performance should be reassessed after any further integration that could affect the availability endpoint.

All reported measurements were obtained from actual local execution. ChatGPT assisted in organizing the results and documentation.