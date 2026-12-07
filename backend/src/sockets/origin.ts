export function isAllowedRequestOrigin(
  headers: {
    origin?: string;
    referer?: string;
  },
  allowedOrigin: string,
): boolean {
  if (typeof headers.origin === "string" && headers.origin.length > 0) {
    return headers.origin === allowedOrigin;
  }

  if (typeof headers.referer !== "string") {
    return false;
  }

  try {
    return new URL(headers.referer).origin === allowedOrigin;
  } catch {
    return false;
  }
}
