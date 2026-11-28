import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const CHECK_TIMEOUT_MS = 15000;

// Never wait forever for Supabase.
function withTimeout<T>(work: PromiseLike<T>, ms: number): Promise<T | "timeout"> {
  return Promise.race([Promise.resolve(work), new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), ms))]);
}

// This only decides where to send the visitor. It reads the saved sign-in from the cookie,
// so it normally makes no network call. The database itself checks every request again
// (Row Level Security), so a fake cookie cannot read or change anything.
export async function updateSession(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isProtected = pathname.startsWith("/teacher");
  const isAuthPage = pathname === "/login" || pathname === "/signup";

  // The home page and student exam pages do not need a teacher session.
  if (!isProtected && !isAuthPage) return NextResponse.next({ request });

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(list: { name: string; value: string; options: CookieOptions }[]) {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  const redirectTo = (path: string, query = "") => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = query;
    const res = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  let signedIn = false;
  try {
    const result = await withTimeout(supabase.auth.getSession(), CHECK_TIMEOUT_MS);
    if (result === "timeout") return isProtected ? redirectTo("/login", "?error=slow") : response;
    signedIn = Boolean(result.data.session);
  } catch {
    return isProtected ? redirectTo("/login", "?error=slow") : response;
  }

  if (!signedIn && isProtected) return redirectTo("/login", `?next=${encodeURIComponent(pathname + search)}`);
  if (signedIn && isAuthPage) return redirectTo("/teacher");
  return response;
}
