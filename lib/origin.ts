// Trust deployment configuration only. Never build the allowlist from request headers.
export function allowedOrigin(
  origin: string | null,
  configured: string | undefined,
  railwayDomain: string | undefined,
  local: boolean,
) {
  if (local) return origin === "http://127.0.0.1:3000";
  if (!origin || !origin.startsWith("https://")) return false;
  const explicit = configured?.trim().replace(/\/$/, "");
  if (explicit && explicit === origin) return true;
  const host = railwayDomain?.trim().toLowerCase();
  return (
    !!host &&
    /^[a-z0-9-]+\.up\.railway\.app$/.test(host) &&
    origin === "https://" + host
  );
}
