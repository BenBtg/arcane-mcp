export interface FieldError {
  location: string;
  message: string;
}

export class ArcaneError extends Error {
  constructor(
    public readonly status: number,
    public readonly operationId: string,
    public readonly title: string,
    public readonly detail?: string,
    public readonly fieldErrors?: FieldError[],
    public readonly permission?: string,
  ) {
    super(`Arcane ${status} ${title}${detail ? `: ${detail}` : ''}`);
    this.name = 'ArcaneError';
  }
}

export function arcaneError(status: number, operationId: string, body: unknown): ArcaneError {
  const problem =
    typeof body === 'object' && body !== null && !Array.isArray(body)
      ? Object.fromEntries(Object.entries(body))
      : {};
  const title = typeof problem.title === 'string' ? problem.title : 'Arcane request failed';
  const detail =
    typeof problem.detail === 'string'
      ? problem.detail
      : typeof body === 'string' && body
        ? body
        : undefined;
  const fieldErrors = Array.isArray(problem.errors)
    ? problem.errors.flatMap((item: unknown) => {
        if (
          typeof item === 'object' &&
          item !== null &&
          'location' in item &&
          'message' in item &&
          typeof item.location === 'string' &&
          typeof item.message === 'string'
        ) {
          return [{ location: item.location, message: item.message }];
        }
        return [];
      })
    : undefined;
  const permission = detail?.match(/permission denied:\s*([a-z0-9_-]+(?::[a-z0-9_-]+)+)/i)?.[1];
  return new ArcaneError(status, operationId, title, detail, fieldErrors, permission);
}
