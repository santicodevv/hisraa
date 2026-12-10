import type { NextRequest } from "next/server";
import { handleAuthenticatedMfaRequest } from "@/lib/auth/mfa-route";

export function GET(request: NextRequest) {
  return handleAuthenticatedMfaRequest(request, "status");
}
