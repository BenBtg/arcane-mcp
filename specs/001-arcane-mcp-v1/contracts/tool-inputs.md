# Canonical tool input schemas (draft)

[tool-inputs.schema.json](tool-inputs.schema.json) defines a Draft 2020-12 input-schema template
under `$defs` for each of the 42 unprefixed catalogue names. The wrapper validates a
`{"tool": "...", "input": {...}}` pair for fixture checking; MCP discovery publishes the
corresponding individual object schema, not the wrapper.

At startup, materialize every `x-configMaximum` value as `maximum` using the named validated
configuration value. Materialize `x-configDefault` as the corresponding `default` annotation.
Remove these template-only keywords from the published schema. Native Arcane list defaults remain
documented in [list-inputs.md](list-inputs.md); omit list queries when defaults are applicable as
specified in [behavior.md](behavior.md). A JSON Schema `default` annotation does not itself mutate
the tool input.

For discovery, each published top-level input property also has a nonempty, fixed server-owned
`description`. An optional fixed server-owned `title` may be present. These human-facing
annotations do not change validation and need not have identical wording across variants; never
derive them from credentials, caller input or upstream text. All validation keywords and defaults
must match the materialized template.

The templates cover types, required and unknown fields, nullability, Unicode whitespace, and
interoperable integer bounds. Enforce the additional path-segment decoding and encoding rules in
[read-inputs.md](read-inputs.md) at runtime, before any target request; standard JSON Schema alone
cannot express their repeated decoding. Reject unpaired surrogate code points in all input strings
and keys at runtime as specified in [behavior.md](behavior.md). Apply environment resolution, conditional writes,
redaction and error contracts as well. Case-specific path rejection fixtures supplement schema
validation. Schema validation must never coerce caller values.

The schemas and their correspondence to every normative contract and fixture remain under T067;
their presence does not indicate that either specification gate is complete.
