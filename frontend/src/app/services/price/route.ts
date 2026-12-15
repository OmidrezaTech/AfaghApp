import { permanentRedirect } from "next/navigation";
import type { NextRequest } from "next/server";

export function GET(request: NextRequest) {
  permanentRedirect(`/services${request.nextUrl.search}`);
}
