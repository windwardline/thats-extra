import { NextResponse, type NextRequest } from "next/server";
import { authConfig } from "@/lib/auth/config";
import { logFailure } from "@/lib/auth/log";
import { provenEmail, sessionClient } from "@/lib/auth/supabase";

/**
 * Renews the session cookie, which a page cannot do while it renders. It lets
 * everyone through: each page and action checks the person for itself.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!authConfig()) return response;
  const client = sessionClient({
    getAll: () => request.cookies.getAll(),
    setAll: (changes, headers) => {
      for (const { name, value } of changes) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      for (const { name, value, options } of changes) response.cookies.set(name, value, options);
      for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
    },
  });
  try {
    await provenEmail(client);
  } catch (err) {
    logFailure("proxy: session not renewed", err);
  }
  return response;
}

export const config = { matcher: ["/app/:path*", "/owner/:path*"] };
