// Background warming for the tab screens so switching tabs is instant.
import { apiFetch } from '@/api/client';

let started = false;
let lastAuthScope: boolean | null = null;

export function warmAppCaches(hasUser: boolean): void {
  if (lastAuthScope !== null && lastAuthScope !== hasUser) started = false;
  lastAuthScope = hasUser;
  if (started) return;
  started = true;
  const urls = [
    '/api/games',
    '/api/seeks',
    '/api/chat/lobby',
    '/api/auth/me?players=1',
    '/api/tournaments/next-up',
    '/api/tournaments',
    '/api/ranks?scope=club&category=cswRapid',
    '/api/clubs',
  ];
  if (hasUser) urls.push('/api/clubs?mine=1', '/api/profile/history');
  void Promise.allSettled(urls.map((url) => apiFetch(url))).then(() => {
    // Allow a later refresh after sign-in/sign-out if needed.
    setTimeout(() => { started = false; }, 30_000);
  });
}
