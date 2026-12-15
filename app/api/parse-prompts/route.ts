import { GoogleGenAI, Type, Schema } from "@google/genai";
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
    const guard = await requireUser(req, { tier: "text", cost: 2 });
    if (!guard.ok) return guard.response;

    const { text, defaultAspectRatio, systemInstruction: customSystemInstruction } = await req.json();

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: "GEMINI_API_KEY not configured on server" }, { status: 500 });
    }

    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      return NextResponse.json({ error: "Please provide text content containing prompts to parse." }, { status: 400 });
    }

    const promptSchema: Schema = {
      type: Type.OBJECT,
      properties: {
        batchTitle: {
          type: Type.STRING,
          description: "Overall title or theme for this batch of prompts (e.g. 'Tad Craig Real Estate Slides')"
        },
        brandVoice: {
          type: Type.STRING,
          description: "Any brand voice or general instructions extracted from the document"
        },
        items: {
          type: Type.ARRAY,
          description: "Array of individual image generation prompts extracted from the text",
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING, description: "Unique identifier for this slide or prompt item (e.g. 'slide-1')" },
              title: { type: Type.STRING, description: "Short title or slide name (e.g. 'Slide 1: The Dog Inspection')" },
              concept: { type: Type.STRING, description: "Theme or concept grouping if present" },
              visualPrompt: { 
                type: Type.STRING, 
                description: "The complete, rich visual prompt to pass to the image generator model (e.g. 'A cinematic photo of two Golden Retrievers...'). Ensure all important visual and photographic details are captured." 
              },
              textOverlay: { 
                type: Type.STRING, 
                description: "Any text overlay, caption, quote, or slogan associated with this image slide" 
              }
            },
            required: ["title", "visualPrompt"]
          }
        }
      },
      required: ["items"]
    };

    const systemInstruction =
      typeof customSystemInstruction === 'string' && customSystemInstruction.trim().length > 0
        ? customSystemInstruction
        : DEFAULT_PROMPT_INJECTIONS.parsePromptsSystemPrompt;

    const response = await genAI.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [
        {
          text: `Please parse and extract all visual prompts and text overlays from the following document:\n\n---\n${text}\n---`
        }
      ],
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: promptSchema
      }
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("No response returned from Gemini text model");
    }

    const parsed = JSON.parse(responseText);

    // Normalize output items
    const items = (parsed.items || []).map((item: any, index: number) => ({
      id: item.id || `prompt-${index + 1}`,
      title: item.title || `Prompt ${index + 1}`,
      concept: item.concept || parsed.batchTitle || "",
      visualPrompt: item.visualPrompt || "",
      textOverlay: item.textOverlay || "",
      aspectRatio: defaultAspectRatio || "1:1"
    })).filter((item: any) => item.visualPrompt.trim().length > 0);

    return NextResponse.json({
      batchTitle: parsed.batchTitle || "Batch Generations",
      brandVoice: parsed.brandVoice || "",
      totalCount: items.length,
      items
    });

  } catch (error: any) {
    console.error("Parse Prompts API Error:", error);
    return NextResponse.json({ 
      error: error.message || "Failed to parse prompts from text" 
    }, { status: 500 });
  }
}
