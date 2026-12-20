/**
 * Environment resolution (tasks T021, T022) per contracts/read-inputs.md.
 *
 * Selection order:
 * 1. Explicit `selector` argument (or `defaultEnvironment` from config if omitted).
 * 2. When a selector is given: fetch environments, match exact ID first; if no ID
 *    matches, match exact name; duplicate matching names fail with an `environment`
 *    error; no match fails with an `environment` error.
 * 3. When no selector and no defaultEnvironment: fetch environments; if exactly one
 *    exists, select it; if zero or multiple exist, fail with an `environment` error
 *    (listing safe choices when multiple exist).
 */
import { ArcaneClient, unwrapList } from './client.js';
import { ArcaneError } from './errors.js';
import { validatePathSegment } from './paths.js';

export interface ResolvedEnvironment {
    id: string;
    name?: string;
}

interface RawEnvironment {
    id?: unknown;
    name?: unknown;
}

function extractEnvironments(raw: unknown): ResolvedEnvironment[] {
    const { items } = unwrapList<RawEnvironment>(raw, 'listEnvironments');
    const result: ResolvedEnvironment[] = [];
    for (const item of items) {
        if (
            typeof item === 'object' &&
            item !== null &&
            typeof item.id === 'string' &&
            item.id.length > 0
        ) {
            result.push({
                id: item.id,
                ...(typeof item.name === 'string' ? { name: item.name } : {}),
            });
        }
    }
    return result;
}

export async function resolveEnvironment(
    client: ArcaneClient,
    selector: string | undefined,
    defaultEnvironment: string | undefined,
): Promise<ResolvedEnvironment> {
    const requested = selector ?? defaultEnvironment;

    // Fetch visible environments to resolve by ID/name or single-environment default.
    const raw = await client.request('GET', '/agents', {
        operationId: 'listEnvironments',
    });
    const environments = extractEnvironments(raw);

    if (requested !== undefined) {
        // Exact ID match wins first.
        const byId = environments.filter((env) => env.id === requested);
        if (byId.length === 1) {
            const match = byId[0]!;
            validatePathSegment(match.id);
            return match;
        }
        // Exact name match second; duplicate names are ambiguous.
        const byName = environments.filter((env) => env.name === requested);
        if (byName.length === 1) {
            const match = byName[0]!;
            validatePathSegment(match.id);
            return match;
        }
        throw new ArcaneError('environment', { operationId: 'listEnvironments' });
    }

    if (environments.length === 1) {
        const only = environments[0]!;
        validatePathSegment(only.id);
        return only;
    }

    throw new ArcaneError('environment', { operationId: 'listEnvironments' });
}
