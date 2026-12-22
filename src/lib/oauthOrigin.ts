export function isTrustedOAuthOrigin(origin: string): boolean {
  return Boolean(origin) && origin === window.location.origin;
}
