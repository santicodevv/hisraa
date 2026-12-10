import type { NextRequest } from "next/server";
import { handlePasswordRequest } from "@/lib/auth/password-route";
export function POST(request: NextRequest) {
  return handlePasswordRequest(request, "change");
}
