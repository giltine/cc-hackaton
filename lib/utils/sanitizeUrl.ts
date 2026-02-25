export function sanitizeUrl(url: string): string {
  if (!url) return "";

  const trimmedUrl = url.trim();

  // Add https:// if no protocol is specified
  if (!/^https?:\/\//i.test(trimmedUrl)) {
    return `https://${trimmedUrl}`;
  }

  return trimmedUrl;
}
