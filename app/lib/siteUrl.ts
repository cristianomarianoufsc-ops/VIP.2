const configuredBaseUrl = process.env.NEXT_PUBLIC_BASE_URL?.trim();

export const SITE_BASE_URL = (
  configuredBaseUrl || 'https://vip-2-kohl.vercel.app'
).replace(/\/+$/, '');

export function getImageShareUrl(shortId: string) {
  return `${SITE_BASE_URL}/img/${encodeURIComponent(shortId)}`;
}
