import { NextResponse, type NextRequest } from "next/server";

/**
 * Redirección optimista: si no hay cookie de sesión, manda al login sin renderizar nada.
 * La verificación REAL (sesión válida, gimnasio, permisos) se hace en el servidor en cada página y acción.
 */
export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has("fyt_session");
  if (!hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/((?!manifest\.webmanifest).*)", "/admin", "/socio/((?!manifest\.webmanifest).*)", "/socio", "/plataforma/:path*"],
};
