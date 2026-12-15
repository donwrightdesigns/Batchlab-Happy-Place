import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/api-guard";
import { decomposeSpicyLayers } from "@/lib/spicy-server";

// Dedicated v1beta client for Nano Banana 3 multi-layer decomposition
const genAIBeta = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || "",
  apiVersion: "v1beta",
  httpOptions: {
    timeout: 300_000,
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
});

const ALLOWED_GEMINI_RATIOS = new Set([
  "1:1",
  "2:3",
  "3:2",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "9:16",
  "16:9",
  "21:9",
  "1:4",
  "1:8",
  "4:1",
  "8:1"
]);

// Pin an explicit budget so the platform default timeout does not cut the
// upstream call short while it is still billing.
export const maxDuration = 180;
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const guard = await requireUser(req, { tier: "generation", cost: 3 });
    if (!guard.ok) return guard.response;

    const {
      base64Data,
      mimeType = "image/jpeg",
      engine = "nano-banana-3",
      prompt = "",
      aspectRatio,
      resolution = "2K",
      spicyApiKey
    } = await req.json();

    if (!base64Data || typeof base64Data !== "string") {
      return NextResponse.json(
        { error: "Source image data is required for layer decomposition." },
        { status: 400 }
      );
    }

    const cleanBase64 = base64Data.includes(",") ? base64Data.split(",")[1] : base64Data;
    const resolvedMime =
      mimeType ||
      base64Data.match(/^data:([^;]+);base64,/)?.[1] ||
      "image/jpeg";

    // Engine 1: ByteDance SeedDream 5.5 Layer Decomposition (SpicyAPI)
    if (engine === "seedream-5.5") {
      const spicyRes = await decomposeSpicyLayers({
        base64Data: `data:${resolvedMime};base64,${cleanBase64}`,
        mimeType: resolvedMime,
        prompt,
        resolution,
        customApiKey: spicyApiKey
      });

      if (spicyRes.error || !spicyRes.layers) {
        return NextResponse.json(
          { error: spicyRes.error || "SeedDream 5.5 layer decomposition failed." },
          { status: spicyRes.statusCode || 502 }
        );
      }

      return NextResponse.json({
        layers: spicyRes.layers,
        modelUsed: spicyRes.modelUsed
      });
    }

    // Engine 2: Google Gemini Nano Banana 3 Multi-Layer Decomposition (v1beta)
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured on the server." },
        { status: 500 }
      );
    }

    const userHint = typeof prompt === "string" && prompt.trim() ? ` Additional focus: ${prompt.trim()}.` : "";
    const decompositionPrompt =
      `Decompose this image into 4 to 6 full-canvas compositing layers kept at their exact original coordinates and scale. ` +
      `Output Layer 0 as a clean, completely inpainted opaque background with foreground subjects removed, followed by separate transparent PNG layers for each distinct foreground subject, object, text, or atmospheric element so stacking them in order reconstructs the original image.${userHint}`;

    const config: Record<string, any> = {
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.HIGH
      }
    };

    const rawRatio = typeof aspectRatio === "string" ? aspectRatio.trim() : "";
    if (rawRatio && ALLOWED_GEMINI_RATIOS.has(rawRatio)) {
      // Explicitly omit imageConfig.background so Layer 0 remains an opaque inpainted background
      config.imageConfig = { aspectRatio: rawRatio };
    }

    const response = await genAIBeta.models.generateContent({
      model: "gemini-nano-banana-3",
      contents: [
        {
          inlineData: {
            mimeType: resolvedMime,
            data: cleanBase64
          }
        },
        { text: decompositionPrompt }
      ],
      config
    });

    if (response.promptFeedback?.blockReason) {
      return NextResponse.json(
        { error: `Layer decomposition blocked by safety filters: ${response.promptFeedback.blockReason}` },
        { status: 400 }
      );
    }

    const parts = response.candidates?.[0]?.content?.parts ?? [];
    const layers: Array<{ index: number; name: string; mimeType: string; base64: string }> = [];

    let idx = 0;
    for (const part of parts) {
      if ((part as any).thought) continue;
      if (part.inlineData?.data) {
        const partMime = part.inlineData.mimeType || (idx === 0 ? "image/jpeg" : "image/png");
        layers.push({
          index: idx,
          name: idx === 0 ? "Layer 0 · Base Background" : `Layer ${idx} · Foreground ${idx}`,
          mimeType: partMime,
          base64: `data:${partMime};base64,${part.inlineData.data}`
        });
        idx++;
      }
    }

    if (layers.length === 0) {
      const textNote = parts
        .filter((p: any) => !p.thought && p.text)
        .map((p: any) => p.text)
        .join(" ")
        .trim();
      return NextResponse.json(
        {
          error: textNote
            ? `Nano Banana 3 did not return image layers: "${textNote.slice(0, 160)}"`
            : "Nano Banana 3 returned no decomposed layers. Try again or add a brief hint."
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      layers,
      modelUsed: "gemini-nano-banana-3"
    });
  } catch (error: any) {
    console.error("Decompose Layers API Error:", error);
    return NextResponse.json(
      { error: error?.message || "Layer decomposition failed" },
      { status: 500 }
    );
  }
}
