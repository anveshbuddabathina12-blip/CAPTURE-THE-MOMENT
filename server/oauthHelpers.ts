import crypto from 'node:crypto';

export type OAuthProvider = 'google' | 'facebook' | 'github';
export type OAuthPortal = 'client' | 'photographer';

interface PendingOAuthState {
  nonceHash: string;
  provider: OAuthProvider;
  portal: OAuthPortal;
  expiresAt: number;
}

interface OAuthHandoffRecord {
  token: string;
  userId: string;
  expiresAt: number;
}

interface OAuthProviderConfig {
  label: string;
  clientIdEnv: string;
  clientSecretEnv: string;
  authorizeUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scope: string;
}

export const OAUTH_PROVIDERS: Record<OAuthProvider, OAuthProviderConfig> = {
  google: {
    label: 'Google',
    clientIdEnv: 'GOOGLE_CLIENT_ID',
    clientSecretEnv: 'GOOGLE_CLIENT_SECRET',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userInfoUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid email profile',
  },
  facebook: {
    label: 'Facebook',
    clientIdEnv: 'FACEBOOK_CLIENT_ID',
    clientSecretEnv: 'FACEBOOK_CLIENT_SECRET',
    authorizeUrl: 'https://www.facebook.com/v21.0/dialog/oauth',
    tokenUrl: 'https://graph.facebook.com/v21.0/oauth/access_token',
    userInfoUrl: 'https://graph.facebook.com/v21.0/me?fields=id,name,email',
    scope: 'email,public_profile',
  },
  github: {
    label: 'GitHub',
    clientIdEnv: 'GITHUB_CLIENT_ID',
    clientSecretEnv: 'GITHUB_CLIENT_SECRET',
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    userInfoUrl: 'https://api.github.com/user',
    scope: 'read:user user:email',
  },
};

export const OAUTH_STATE_COOKIE_NAME = 'oauth_state_nonce';
export const OAUTH_HANDOFF_COOKIE_NAME = 'oauth_session';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const HANDOFF_TTL_MS = 60 * 1000; // 60 seconds
const MAX_ENTRIES = 500;

const g = globalThis as unknown as {
  __cmOAuthPendingStates?: Map<string, PendingOAuthState>;
  __cmOAuthHandoffs?: Map<string, OAuthHandoffRecord>;
};

const pendingStates = (g.__cmOAuthPendingStates ??= new Map<string, PendingOAuthState>());
const oauthHandoffs = (g.__cmOAuthHandoffs ??= new Map<string, OAuthHandoffRecord>());

function pruneMap<T extends { expiresAt: number }>(map: Map<string, T>): void {
  const now = Date.now();
  for (const [key, entry] of map.entries()) {
    if (entry.expiresAt <= now) {
      map.delete(key);
    }
  }
  while (map.size >= MAX_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

export function isSupportedProvider(value: string): value is OAuthProvider {
  return value === 'google' || value === 'facebook' || value === 'github';
}

export function getProviderCredentials(
  provider: OAuthProvider
): { clientId: string; clientSecret: string } | null {
  const cfg = OAUTH_PROVIDERS[provider];
  const clientId = (process.env[cfg.clientIdEnv] || '').trim();
  const clientSecret = (process.env[cfg.clientSecretEnv] || '').trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function getConfiguredProviders(): Record<OAuthProvider, boolean> {
  return {
    google: Boolean(getProviderCredentials('google')),
    facebook: Boolean(getProviderCredentials('facebook')),
    github: Boolean(getProviderCredentials('github')),
  };
}

export function getAppUrl(): string {
  const raw = (process.env['APP_URL'] || '').trim().replace(/\/+$/, '');
  return raw;
}

export function getExpectedOrigin(): string | null {
  const appUrl = getAppUrl();
  if (!appUrl) return null;
  try {
    return new URL(appUrl).origin;
  } catch {
    return null;
  }
}

export function getOAuthRedirectUri(): string {
  const appUrl = getAppUrl();
  if (!appUrl) {
    throw new Error('APP_URL is not configured on the server.');
  }
  return `${appUrl}/auth/callback`;
}

export function isAllowedRequestOrigin(originHeader?: string): boolean {
  if (!originHeader) return false;
  const expected = getExpectedOrigin();
  if (!expected) return false;
  return originHeader === expected;
}

export function createOAuthState(
  provider: OAuthProvider,
  portal: OAuthPortal
): { state: string; nonce: string } {
  pruneMap(pendingStates);
  const state = crypto.randomBytes(24).toString('base64url');
  const nonce = crypto.randomBytes(24).toString('base64url');
  const nonceHash = crypto.createHash('sha256').update(nonce).digest('hex');
  pendingStates.set(state, {
    nonceHash,
    provider,
    portal,
    expiresAt: Date.now() + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  state: string,
  cookieNonce?: string
): { provider: OAuthProvider; portal: OAuthPortal } | null {
  if (!state || !cookieNonce) return null;
  const entry = pendingStates.get(state);
  // Single-use: always delete before returning
  pendingStates.delete(state);
  if (!entry || entry.expiresAt <= Date.now()) return null;

  const candidateHash = crypto.createHash('sha256').update(cookieNonce).digest('hex');
  const a = Buffer.from(entry.nonceHash, 'hex');
  const b = Buffer.from(candidateHash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  return { provider: entry.provider, portal: entry.portal };
}

export function saveOAuthHandoff(token: string, userId: string): string {
  pruneMap(oauthHandoffs);
  const handoffId = crypto.randomBytes(24).toString('base64url');
  oauthHandoffs.set(handoffId, {
    token,
    userId,
    expiresAt: Date.now() + HANDOFF_TTL_MS,
  });
  return handoffId;
}

export function consumeOAuthHandoff(
  handoffId?: string
): { token: string; userId: string } | null {
  if (!handoffId) return null;
  const entry = oauthHandoffs.get(handoffId);
  oauthHandoffs.delete(handoffId);
  if (!entry || entry.expiresAt <= Date.now()) return null;
  return { token: entry.token, userId: entry.userId };
}

export function buildAuthorizeUrl(provider: OAuthProvider, state: string): string {
  const cfg = OAUTH_PROVIDERS[provider];
  const creds = getProviderCredentials(provider);
  if (!creds) {
    throw new Error(
      `${cfg.label} sign-in isn't configured yet. Add ${cfg.clientIdEnv} and ${cfg.clientSecretEnv} in Settings > Secrets.`
    );
  }
  const params = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: getOAuthRedirectUri(),
    response_type: 'code',
    scope: cfg.scope,
    state,
  });
  if (provider === 'google') {
    params.set('prompt', 'select_account');
  }
  return `${cfg.authorizeUrl}?${params.toString()}`;
}

export interface OAuthUserProfile {
  email: string;
  fullName: string;
}

export async function exchangeCodeAndFetchProfile(
  provider: OAuthProvider,
  code: string
): Promise<OAuthUserProfile> {
  const cfg = OAUTH_PROVIDERS[provider];
  const creds = getProviderCredentials(provider);
  if (!creds) {
    throw new Error(`${cfg.label} sign-in credentials are missing.`);
  }
  const redirectUri = getOAuthRedirectUri();

  // Exchange code for access token
  let accessToken = '';
  if (provider === 'github') {
    const tokenRes = await fetch(cfg.tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    });
    const tokenData = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      error_description?: string;
      error?: string;
    };
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'GitHub token exchange failed.');
    }
    accessToken = tokenData.access_token;
  } else if (provider === 'google') {
    const body = new URLSearchParams({
      code,
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });
    const tokenRes = await fetch(cfg.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const tokenData = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      error_description?: string;
      error?: string;
    };
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Google token exchange failed.');
    }
    accessToken = tokenData.access_token;
  } else {
    // Facebook
    const params = new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      redirect_uri: redirectUri,
      code,
    });
    const tokenRes = await fetch(`${cfg.tokenUrl}?${params.toString()}`);
    const tokenData = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      error?: { message?: string };
    };
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error?.message || 'Facebook token exchange failed.');
    }
    accessToken = tokenData.access_token;
  }

  // Fetch user profile
  const profileHeaders: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: 'application/json',
  };
  if (provider === 'github') {
    profileHeaders['User-Agent'] = 'Capturing-Moments-App';
  }

  const profileRes = await fetch(cfg.userInfoUrl, { headers: profileHeaders });
  const profile = (await profileRes.json().catch(() => ({}))) as {
    email?: string;
    name?: string;
    login?: string;
  };
  if (!profileRes.ok) {
    throw new Error(`Unable to read your ${cfg.label} profile.`);
  }

  let email = String(profile.email || '').trim().toLowerCase();
  const fullName = String(profile.name || profile.login || '').trim().slice(0, 80);

  if (provider === 'github' && !email) {
    const emailsRes = await fetch('https://api.github.com/user/emails', {
      headers: profileHeaders,
    });
    if (emailsRes.ok) {
      const emails = (await emailsRes.json().catch(() => [])) as Array<{
        email?: string;
        primary?: boolean;
        verified?: boolean;
      }>;
      const best =
        emails.find((e) => e.primary && e.verified) ||
        emails.find((e) => e.verified) ||
        emails[0];
      if (best?.email) {
        email = String(best.email).trim().toLowerCase();
      }
    }
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(
      `Your ${cfg.label} account did not provide a verified email address. Please allow email access or sign in with email.`
    );
  }

  return {
    email,
    fullName: fullName.length >= 2 ? fullName : email.split('@')[0],
  };
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Sign-in could not be completed.' };
  // Escape "<" to avoid script-tag breakout
  const serialized = JSON.stringify(payload).replace(/</g, '\\u003c');
  const heading = success ? 'Sign-in complete' : 'Sign-in interrupted';
  const note = success
    ? 'Returning to Capturing Moments…'
    : (errorMessage || 'Please close this window and try again.')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${heading}</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #0D0D0F; color: #F4F4F5; padding: 24px; text-align: center; }
      .card { max-width: 360px; border: 1px solid #27272A; border-radius: 12px; padding: 28px; background: #141417; }
      h1 { font-size: 18px; margin: 0 0 8px; font-weight: 600; }
      p { font-size: 13px; color: #A1A1AA; margin: 0; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${heading}</h1>
      <p>${note}</p>
    </div>
    <script>
      (function () {
        var msg = ${serialized};
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(msg, window.location.origin);
          }
        } catch (e) {}
        setTimeout(function () { window.close(); }, ${success ? 180 : 1800});
      })();
    </script>
  </body>
</html>`;
}
