import { NextRequest, NextResponse } from "next/server";

import { requireUser } from "@/lib/api-guard";
// Pin an explicit budget so the platform default timeout does not cut the
// upstream call short while it is still billing.
export const maxDuration = 120;
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const guard = await requireUser(req, { tier: "polling", cost: 2 });
    if (!guard.ok) return guard.response;

    const { uri } = await req.json();

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: "GEMINI_API_KEY not configured on server" }, { status: 500 });
    }

    if (!uri) {
      return NextResponse.json({ error: "URI is required" }, { status: 400 });
    }

    // The request below attaches the server's Gemini API key. Without this
    // check any caller could pass their own URL and have the key delivered to
    // them, so the destination is pinned to Google's own hosts over TLS.
    let parsed: URL;
    try {
      parsed = new URL(String(uri));
    } catch {
      return NextResponse.json({ error: "Malformed URI" }, { status: 400 });
    }
    const hostAllowed =
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'generativelanguage.googleapis.com' ||
        parsed.hostname.endsWith('.googleapis.com') ||
        parsed.hostname.endsWith('.google.com'));
    if (!hostAllowed) {
      return NextResponse.json(
        { error: "Refusing to fetch media from a non-Google host." },
        { status: 400 }
      );
    }

    const videoRes = await fetch(parsed.toString(), {
      headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY || "" }
    });

    if (!videoRes.ok) {
      throw new Error(`Failed to fetch video from Veo: ${videoRes.statusText}`);
    }

    const arrayBuffer = await videoRes.arrayBuffer();
    const base64Video = Buffer.from(arrayBuffer).toString('base64');
    
    return NextResponse.json({ 
      base64: `data:video/mp4;base64,${base64Video}`
    });
  } catch (error: any) {
    console.error("Video Download Error:", error);
    return NextResponse.json({ error: error.message || "Failed to download video" }, { status: 500 });
  }
}
