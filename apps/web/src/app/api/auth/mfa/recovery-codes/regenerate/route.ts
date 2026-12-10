import type { NextRequest } from "next/server";
import { handleAuthenticatedMfaRequest } from "@/lib/auth/mfa-route";

export function POST(request: NextRequest) {
  return handleAuthenticatedMfaRequest(request, "recovery-codes/regenerate");
}
