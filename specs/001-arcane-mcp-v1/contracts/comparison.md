# Variant comparison plan

The initial comparison defaults to Rust and TypeScript because a TypeScript prototype already
exists. Python may be added or substituted without changing the common behavior. The prototype is
historical work, not the reference for correctness or a reason to select a winner in advance.
Every variant is assessed independently against the pinned API and shared contracts.

## Isolation and artifacts

Keep the common specification and fixtures versioned together on `main`; develop each variant in
its own branch or checkout. The preserved TypeScript work is on `typescript-prototype`. Use a
distinct implementation identifier such as `rust`, `typescript` or `python` in build artifacts
and image tags, and include the revision when publishing. Registry, image name, tag and checkout
paths are configurable; no variant may overwrite another's artifact by default.

## Shared conformance invocation

The common harness and fixtures are versioned alongside the specification, independently of any
variant. The harness accepts an operator-supplied executable command and working directory rather
than assuming a language or package layout. For stdio it starts the supplied command with
`MCP_TRANSPORT=stdio` and the `serve` argument, a loopback mock Arcane URL and synthetic credentials;
it exchanges MCP messages over the process's stdin and stdout. It captures diagnostics and audit
records separately. HTTP scenarios use a loopback listener and the same mock fixtures, with
transport configuration passed to the supplied executable.

Run the same scenario and fixture revision for each variant. Record its full source revision,
redacted command identity, nonsecret configuration, platform and pass/fail/not-run result per
scenario. Report shape and aggregation are defined in
[conformance-report.md](fixtures/conformance-report.md). Normalize only the
values identified in [acceptance.md](acceptance.md); do not suppress meaningful differences.
Complete fixture definitions remain under specification gate T068. Implementing the harness and
materializing executable fixtures is later work under T072, after the specification gates; this
invocation is a contract, not a claim that they already exist.

## Optional performance comparison

Functional conformance comes first. If measuring performance, run every variant on the same host
and architecture against the same loopback mock and pinned fixture, with no live Arcane traffic.
Record hardware, OS, runtime and compiler versions, build configuration, variant revisions and
background-load conditions. Use the same `container_counts` success scenario and one outstanding
request at a time; exclude process startup from per-call timings. Alternate variant order between
repetitions.

Default to 100 warm-up calls and 1,000 measured calls per repetition, with three repetitions.
Warm-up count, measured count, repetitions, workload and concurrency are configurable and must be
reported. Time each call with a monotonic clock and report the sample count, median and 95th
percentile latency using the nearest-rank method, as well as errors and timeouts. Record startup
time separately. If memory is measured, report its sampling method and scope, and use the same
method for every variant. Report raw results rather than declaring a winner or inventing a
pass/fail performance threshold.
