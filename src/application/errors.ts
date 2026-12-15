export class SafeOperationalError extends Error {
  readonly safeForAudit = true;
}

export function isSafeOperationalError(
  error: unknown,
): error is SafeOperationalError {
  // Cached runtimes can use a separate Next.js bundle's error constructor.
  return (
    error instanceof Error &&
    "safeForAudit" in error &&
    error.safeForAudit === true
  );
}
