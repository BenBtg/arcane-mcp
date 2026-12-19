/**
 * A credential that must never be logged, audited or serialised by accident.
 *
 * `toString()` and `toJSON()` return a fixed redaction marker, so accidental
 * interpolation into diagnostics or audit records cannot leak the value. Call
 * `reveal()` only where the credential is genuinely required (for example when
 * building an outgoing request header).
 */
export class Secret {
    #value: string;

    constructor(value: string) {
        this.#value = value;
    }

    reveal(): string {
        return this.#value;
    }

    toString(): string {
        return '[REDACTED]';
    }

    toJSON(): string {
        return '[REDACTED]';
    }
}
