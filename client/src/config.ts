// Default public server URL (auto-used by Android/Electron; web browsers use current origin)
export const DEPLOYED_SERVER_URL = 'https://scenecall-live.onrender.com';

const STORAGE_KEY_SERVER_URL = 'scenecall_server_url';

export function normalizeServerUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function isNativeOrFileOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const { protocol, hostname } = window.location;
  // Capacitor Android uses https://localhost, Electron uses file://
  return (
    protocol === 'file:' ||
    protocol === 'capacitor:' ||
    (protocol === 'https:' && hostname === 'localhost')
  );
}

export function getServerUrl(): string {
  if (typeof window === 'undefined') return DEPLOYED_SERVER_URL || 'http://localhost:3001';

  const saved = localStorage.getItem(STORAGE_KEY_SERVER_URL);
  if (saved && saved.trim()) {
    return normalizeServerUrl(saved);
  }

  // If opened directly in a browser on a real host (e.g., Railway or Vite dev server), use same origin
  if (!isNativeOrFileOrigin()) {
    return normalizeServerUrl(window.location.origin);
  }

  // Native Android/iOS or Electron: use deployed public server URL
  return normalizeServerUrl(DEPLOYED_SERVER_URL || 'http://localhost:3001');
}

export function setServerUrl(url: string): void {
  const cleaned = normalizeServerUrl(url);
  if (cleaned) {
    localStorage.setItem(STORAGE_KEY_SERVER_URL, cleaned);
  } else {
    localStorage.removeItem(STORAGE_KEY_SERVER_URL);
  }
}

export function getWsUrl(serverUrl: string): string {
  const cleaned = normalizeServerUrl(serverUrl);
  if (cleaned.startsWith('https://')) {
    return `wss://${cleaned.slice('https://'.length)}/ws`;
  }
  if (cleaned.startsWith('http://')) {
    return `ws://${cleaned.slice('http://'.length)}/ws`;
  }
  return `wss://${cleaned}/ws`;
}

export function getInviteLink(roomCode: string, serverUrl: string): string {
  const base = normalizeServerUrl(serverUrl);
  return `${base}/?room=${encodeURIComponent(roomCode)}`;
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 3; i++) {
    part1 += chars[Math.floor(Math.random() * chars.length)];
    part2 += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${part1}-${part2}`;
}

export function extractRoomCode(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const u = new URL(trimmed);
      const param = u.searchParams.get('room');
      if (param) return param.trim().toUpperCase();
    }
  } catch {
    // Not a URL, treat as raw room code
  }
  return trimmed.toUpperCase();
}
