/** Browser: same-origin `/api/*` via Next.js rewrite (no CORS). Server: direct API URL. */
export function getApiBase(): string {
  if (typeof window !== 'undefined') {
    return '';
  }
  return process.env.NEXT_PUBLIC_API_URL ?? process.env.API_URL ?? 'http://localhost:4000';
}

/** Socket.io must hit the API host directly (not rewritten). */
export function getSocketUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    if (hostname.startsWith('flipkart.')) {
      return `${protocol}//api.${hostname.slice('flipkart.'.length)}`;
    }
  }
  return 'http://localhost:4000';
}
