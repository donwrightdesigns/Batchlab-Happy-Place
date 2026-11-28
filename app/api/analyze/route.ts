import { GoogleGenAI, Type } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_PROMPT_INJECTIONS } from "@/lib/prompts";

const genAI = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || "",
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build'
    }
  }
});

export async function POST(req: NextRequest) {
  try {
    const { base64Data, mimeType, model, systemPrompt } = await req.json();

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: "GEMINI_API_KEY not configured on server" }, { status: 500 });
    }

    const activeModel =
      model && !model.includes("-image") ? model : "gemini-4-hydrogen";

    const result = await genAI.models.generateContent({
      model: activeModel,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            critique: {
              type: Type.STRING,
              description: "A concise 2-sentence objective diagnostic review tailored strictly to the actual subject and composition in the photo."
            },
            suggestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Exactly 5 short, direct, actionable editing prompt phrases (under 10 words each) tailored to what is actually shown in this specific image."
            },
            markdown: {
              type: Type.STRING,
              description: "A concise markdown summary covering the critique and 5 actionable bullet points."
            }
          },
          required: ["critique", "suggestions", "markdown"]
        }
      },
      contents: [
        {
          inlineData: {
            data: base64Data,
            mimeType: mimeType || "image/jpeg",
          },
        },
        {
          text:
            typeof systemPrompt === 'string' && systemPrompt.trim().length > 0
              ? systemPrompt.trim()
              : DEFAULT_PROMPT_INJECTIONS.analyzeSystemPrompt,
        },
      ]
    });

    const raw = (result.text ?? "{}").trim();
    let parsed: any = {};
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = { critique: raw, suggestions: [], markdown: raw };
    }

    const suggestions = Array.isArray(parsed.suggestions)
      ? parsed.suggestions.filter((s: any) => typeof s === 'string' && s.trim().length > 0).slice(0, 5)
      : [];

    const displayText = parsed.markdown || parsed.critique || raw;

    return NextResponse.json({
      text: displayText,
      critique: parsed.critique || displayText,
      suggestions
    });
  } catch (error: any) {
    console.error("Analyze API Error:", error);
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
  }
}
