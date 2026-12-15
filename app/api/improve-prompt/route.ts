import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/api-guard";
import { DEFAULT_PROMPT_INJECTIONS } from "@/lib/prompts";

const genAI = new GoogleGenAI({ 
  apiKey: process.env.GEMINI_API_KEY || "",
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build'
    }
  }
});

// Pin an explicit budget so the platform default timeout does not cut the
// upstream call short while it is still billing.
export const maxDuration = 60;
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const guard = await requireUser(req, { tier: "text", cost: 1 });
    if (!guard.ok) return guard.response;

    const {
      prompt,
      mode = 'create',
      category = 'general',
      systemInstruction: customSystemInstruction
    } = await req.json();

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: "GEMINI_API_KEY not configured" }, { status: 500 });
    }

    if (!prompt || !prompt.trim()) {
      return NextResponse.json({ error: "No prompt provided to improve" }, { status: 400 });
    }

    const systemInstruction =
      typeof customSystemInstruction === 'string'
        ? customSystemInstruction
        : DEFAULT_PROMPT_INJECTIONS.improvePromptSystemPrompt;

    const response = await genAI.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [
        {
          text: `Mode: ${mode === 'edit' ? 'Image Enhancement / Retouching' : 'Generative Text-to-Image Creation'}\nCategory: ${category}\nOriginal User Prompt:\n"${prompt.trim()}"\n\nGenerate the improved, enriched prompt:`
        }
      ],
      config: systemInstruction.trim() ? { systemInstruction } : undefined
    });

    const improvedPrompt = response.text?.trim() || prompt;
    return NextResponse.json({ improvedPrompt });
  } catch (error: any) {
    console.error("Improve Prompt API Error:", error);
    return NextResponse.json({ error: error.message || "Failed to improve prompt" }, { status: 500 });
  }
}
