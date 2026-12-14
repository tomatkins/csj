import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proxy } from '@/proxy';
import { createClient } from '@/lib/supabase/server';

const supabaseUrl = 'https://testproject.supabase.co';
const anonKey = 'test-anon-key';
const cookieName = 'sb-testproject-auth-token';
const userId = '11111111-1111-1111-1111-111111111111';

type StoredCookie = { name: string; value: string; options?: unknown };

const cookieJar = vi.hoisted(() => {
  const jar = new Map<string, StoredCookie>();
  return {
    jar,
    getAll() {
      return [...jar.values()].map(({ name, value }) => ({ name, value }));
    },
    set(name: string, value: string, options?: unknown) {
      jar.set(name, { name, value, options });
    },
  };
});

vi.mock('next/headers', () => ({
  cookies: async () => cookieJar,
}));

const authUser = {
  id: userId,
  aud: 'authenticated',
  role: 'authenticated',
  email: 'ada@example.com',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: {},
  created_at: '2024-01-01T00:00:00.000Z',
};

function jwt(exp: number) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      email: authUser.email,
      role: 'authenticated',
      aud: 'authenticated',
      exp,
    }),
  ).toString('base64url');
  return `${header}.${payload}.dGVzdA`;
}

function sessionCookie(session: { access_token: string; refresh_token: string; expires_at: number }) {
  const stored = {
    ...session,
    expires_in: 3600,
    token_type: 'bearer',
    user: authUser,
  };
  return `base64-${Buffer.from(JSON.stringify(stored)).toString('base64url')}`;
}

function decodeAuthCookie(value: string) {
  expect(value.startsWith('base64-')).toBe(true);
  return JSON.parse(Buffer.from(value.slice('base64-'.length), 'base64url').toString('utf8')) as {
    refresh_token: string;
    access_token: string;
  };
}

function request(pathname: string, cookie?: string) {
  return new NextRequest(`http://localhost:3000${pathname}`, {
    headers: cookie ? { cookie: `${cookieName}=${cookie}` } : undefined,
  });
}

describe('supabase session refresh', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = supabaseUrl;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anonKey;
    cookieJar.jar.clear();
    cookieJar.set = (name, value, options) => {
      cookieJar.jar.set(name, { name, value, options });
    };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('redirects an unauthenticated request on a protected route to sign-in', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('auth should not be called'))));

    for (const path of ['/dashboard', '/music', '/lessons', '/contact']) {
      const response = await proxy(request(path));
      expect(response.status).toBe(307);
      expect(response.headers.get('location')).toBe(`http://localhost:3000/signin`);
    }
  });

  it('lets a request with a valid mocked session through', async () => {
    const exp = Math.floor(Date.now() / 1000) + 60 * 60;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url === `${supabaseUrl}/auth/v1/user`) {
        return Response.json(authUser);
      }
      throw new Error(`unexpected auth request ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await proxy(
      request(
        '/dashboard',
        sessionCookie({
          access_token: jwt(exp),
          refresh_token: 'refresh-valid',
          expires_at: exp,
        }),
      ),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
    expect(fetchMock).toHaveBeenCalled();
  });

  it('writes refreshed auth cookies and cache headers on the response', async () => {
    const expiredAt = Math.floor(Date.now() / 1000) - 120;
    const refreshedExp = Math.floor(Date.now() / 1000) + 60 * 60;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url === `${supabaseUrl}/auth/v1/token?grant_type=refresh_token`) {
        const body = JSON.parse(String(init?.body)) as { refresh_token?: string };
        expect(body.refresh_token).toBe('refresh-old');
        return Response.json({
          access_token: jwt(refreshedExp),
          refresh_token: 'refresh-new',
          expires_in: 3600,
          token_type: 'bearer',
          user: authUser,
        });
      }
      if (url === `${supabaseUrl}/auth/v1/user`) {
        return Response.json(authUser);
      }
      throw new Error(`unexpected auth request ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await proxy(
      request(
        '/dashboard',
        sessionCookie({
          access_token: jwt(expiredAt),
          refresh_token: 'refresh-old',
          expires_at: expiredAt,
        }),
      ),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
    const refreshed = response.cookies.get(cookieName);
    expect(refreshed).toBeDefined();
    expect(decodeAuthCookie(refreshed!.value).refresh_token).toBe('refresh-new');
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(response.headers.get('expires')).toBe('0');
    expect(response.headers.get('pragma')).toBe('no-cache');
  });

  it('writes refreshed auth cookies through the server client', async () => {
    const expiredAt = Math.floor(Date.now() / 1000) - 120;
    const refreshedExp = Math.floor(Date.now() / 1000) + 60 * 60;
    cookieJar.set(
      cookieName,
      sessionCookie({
        access_token: jwt(expiredAt),
        refresh_token: 'refresh-old',
        expires_at: expiredAt,
      }),
    );
    vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url === `${supabaseUrl}/auth/v1/token?grant_type=refresh_token`) {
        return Response.json({
          access_token: jwt(refreshedExp),
          refresh_token: 'refresh-new',
          expires_in: 3600,
          token_type: 'bearer',
          user: authUser,
        });
      }
      if (url === `${supabaseUrl}/auth/v1/user`) {
        return Response.json(authUser);
      }
      throw new Error(`unexpected auth request ${url}`);
    });

    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();

    expect(error).toBeNull();
    expect(data?.claims.sub).toBe(userId);
    const written = cookieJar.jar.get(cookieName);
    expect(written).toBeDefined();
    expect(decodeAuthCookie(written!.value).refresh_token).toBe('refresh-new');
  });
});
