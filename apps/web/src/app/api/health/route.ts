import { NextResponse, type NextRequest } from "next/server";
import { getRedisClient } from "@/lib/auth/redis";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const check = request.nextUrl.searchParams.get("check");

  if (check === "ready") {
    try {
      const pong = await getRedisClient().ping();
      if (pong !== "PONG") {
        throw new Error("Unexpected Redis ping response");
      }
      return NextResponse.json(
        { status: "ok", service: "hisraa-web", redis: "ok" },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    } catch {
      return NextResponse.json(
        { status: "degraded", service: "hisraa-web", redis: "unreachable" },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  return NextResponse.json(
    { status: "ok", service: "hisraa-web" },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
