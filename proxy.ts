import { NextRequest, NextResponse } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

const protectedRoutes = ['/dashboard', '/music', '/lessons', '/contact'];

const sessionCacheHeaders = ['cache-control', 'expires', 'pragma'];

export async function proxy(request: NextRequest) {
  const { response, claims } = await updateSession(request);
  const isProtected = protectedRoutes.some((route) => request.nextUrl.pathname.startsWith(route));

  if (isProtected && !claims) {
    const redirect = NextResponse.redirect(new URL('/signin', request.url));
    response.cookies.getAll().forEach((cookie) => {
      redirect.cookies.set(cookie);
    });
    for (const header of sessionCacheHeaders) {
      const value = response.headers.get(header);
      if (value) redirect.headers.set(header, value);
    }
    return redirect;
  }

  return response;
}

export const config = {
  matcher: ['/dashboard/:path*', '/music/:path*', '/lessons/:path*', '/contact/:path*'],
};
