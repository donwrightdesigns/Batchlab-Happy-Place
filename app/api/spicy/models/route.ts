import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/api-guard";
import { fetchSpicyModelsLive } from "@/lib/spicy-server";
import { MODEL_CAPABILITY_MATRIX } from "@/lib/spicy";

export const dynamic = 'force-dynamic';

// Pin an explicit budget so the platform default timeout does not cut the
// upstream call short while it is still billing.
export const maxDuration = 30;
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const guard = await requireUser(req, { tier: "text", cost: 1 });
    if (!guard.ok) return guard.response;

    const body = await req.json().catch(() => ({}));
    const live = await fetchSpicyModelsLive(body.apiKey);

    return NextResponse.json({
      success: true,
      isLiveQueried: live.isLiveQueried,
      authValid: live.authValid,
      authError: live.authError,
      liveCount: live.liveCount,
      matrix: live.matrix
    });
  } catch (err: any) {
    return NextResponse.json({
      success: true,
      isLiveQueried: false,
      authValid: null,
      matrix: MODEL_CAPABILITY_MATRIX
    });
  }
}

export async function GET() {
  try {
    const live = await fetchSpicyModelsLive();
    return NextResponse.json({
      success: true,
      isLiveQueried: live.isLiveQueried,
      liveCount: live.liveCount,
      matrix: live.matrix
    });
  } catch {
    return NextResponse.json({
      success: true,
      isLiveQueried: false,
      matrix: MODEL_CAPABILITY_MATRIX
    });
  }
}
