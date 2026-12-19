# Redaction contract

Only container-log and Compose text may be returned as unstructured content with best-effort
redaction and a warning that unknown secrets may remain. Arbitrary upstream error and progress
text, process command lines, activity message bodies, event titles and descriptions, and project
update error messages are suppressed rather than shared. Arcane's stored logs are not modified.

## Structured secrets

Never return, log or audit configured Arcane API keys, MCP bearer tokens, registry credentials or
`.env` field values. Suppress every `.env` value, including empty values and values that do not
look sensitive; variable names may be shown. `ARCANE_SHOW_ENV_VALUES` does not relax this rule.
Arguments containing `envContent`, container `env`, authorization headers or credentials must
not be copied into audit or diagnostic records. Compose arguments are represented there only by
length and hash.

Recognize nonempty configured credentials and nonempty values from `.env` or container environment
arguments in the current call as known secrets. Also recognize values successfully parsed from
`.env` fields returned by Arcane in that call, including quoted and multiline values. Always
suppress the entire returned `.env` field if parsing fails; other unstructured content remains
subject to the documented best-effort policy. Mask exact occurrences in caller- or upstream-derived
strings in a response, diagnostic or audit record; do not retain values beyond the call merely
for detection. An empty value is not used as a global substring pattern. Short values may cause
false positives; confidentiality takes precedence over preserving matching data. Fixed protocol
and schema keys, fixed allowlisted codes and numeric or boolean values are not scanned as strings:
a credential can coincidentally equal a required constant or a public count, and changing those
constants would make the protocol unparsable. Never insert an actual credential into a fixed label.

For a present `environment_get.apiUrl`, accept an absolute HTTP(S) URL with a host; otherwise
return a safe `invalid-response`. Before applying known-secret masking, remove any userinfo and its `@`, and
remove the entire query and fragment, including their delimiters. Preserve the remaining scheme,
host, port and path verbatim without URL normalization or percent-decoding. This prevents
credentials in URL components from becoming structured output.

## Conservative `.env` parsing

The shared parser recognizes blank lines and lines whose first non-whitespace character is `#`.
An assignment starts with optional horizontal whitespace, optional `export` followed by horizontal
whitespace, an ASCII name matching `[A-Za-z_][A-Za-z0-9_]*`, optional horizontal whitespace, `=`,
and optional horizontal whitespace. Preserve the names in source order, including duplicates.
Do not interpolate variables or execute shell syntax.
Horizontal whitespace means U+0009 or U+0020 throughout this contract. A quote is escaped when
immediately preceded by an odd number of consecutive backslashes.

An unquoted value ends at the line ending or at a `#` preceded by horizontal whitespace; strip
trailing horizontal whitespace. A single- or double-quoted value ends at the matching unescaped
quote and may span lines. In single quotes, only `\\` and `\'` are supported escapes. In double
quotes, only `\\`, `\"`, `\n`, `\r` and `\t` are supported escapes. After a closing quote,
only horizontal whitespace and an optional `#` comment are allowed before the line ending.
Treat CRLF as a line ending and normalize it to LF within a multiline parsed value.

Recognize both the decoded nonempty value and its nonempty lexical content between quotes, when
different, as known secrets for the call. If any nonblank line, escape or quoted value is not
recognized, fail the entire parse, suppress the entire `.env` field, omit `envKeys`, and emit
`env-unparsed`. This conservative subset may reject otherwise valid dotenv dialects. It must not
guess at unknown syntax or claim to detect the rejected values elsewhere.

## Minimum best-effort recognition

Before truncating allowed unstructured text, replace every recognized sensitive value with
`[REDACTED]`. Recognition folds ASCII A–Z to a–z for keys and authentication scheme names;
it does not apply locale-specific or Unicode case folding:

1. Exact nonempty known secrets as defined above, including repeated occurrences.
2. Credentials following `Authorization:` with a `Bearer` or `Basic` scheme, allowing horizontal
   whitespace. Mask the credential token through the next whitespace or line ending.
3. User information before `@` in an absolute `http://` or `https://` URL. Mask the entire
   user-info component; retain the scheme and host.
4. Single-line assignments whose key is `password`, `passwd`, `secret`, `token`, `api_key`,
   `api-key` or `apikey`, optionally surrounded by matching single or double quotes, followed by
   optional horizontal whitespace, `=` or `:`, and optional horizontal whitespace. The key,
   including any opening quote, must not be immediately preceded by an ASCII letter, digit,
   underscore or hyphen. Mask an unquoted value through the next Unicode 15.1 `White_Space` character,
   comma, semicolon, `}` or `]`; mask a single- or double-quoted value through its matching
   unescaped quote. If the closing quote is missing before the line ending, mask the remainder of
   that line.

Recognizers apply to text across input chunk boundaries before line selection and byte truncation.
Find all recognized value spans in the original decoded input, merge overlapping spans, and replace
each merged span once. Do not first mutate the text and then search it, since one replacement
could conceal an overlapping known secret. Adjacent spans that do not overlap are replaced
separately. Do not emit a partial recognized value merely because the stream was chunked or truncated.
Exact known-secret matching also applies across line boundaries. Unsupported transformations,
including base64, URL encoding, arbitrary partial values, multiline YAML blocks that do not match a
known value, and control-sequence obfuscation, may remain visible; warnings and documentation must
say unknown or transformed secrets can remain. Do not equate this minimum recognizer set with a
guarantee that arbitrary secrets are detectable.

## Planned deterministic checks

- Split each supported example at every byte boundary, including UTF-8 boundaries, and verify
  the same masked text as an unsplit input. Repeat near the last-line and byte-limit boundaries.
- Test repeated, overlapping, quoted and escaped known secrets, single-character known values,
  empty values, missing closing quotes and nonsecret lookalikes. Check that masking happens before
  truncation and the result remains valid UTF-8.
- Seed distinct benign markers into suppressed channels as well as recognizable synthetic
  credentials. Assert that no arbitrary suppressed-channel marker is returned or logged, and
  that API keys, bearer tokens and `.env` values never appear in audit or diagnostics.
- Test unsupported encodings and multiline transformations separately, record their residual
  exposure without copying them into test logs, and require the unstructured-output warning.
