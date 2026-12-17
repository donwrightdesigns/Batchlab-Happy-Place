import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/api-guard";
import { normalizeStudioDomain } from "@/lib/gemini";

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
      messages, 
      currentPrompt, 
      activeImageName, 
      referenceAnchorName, 
      mediaType = 'image',
      domain = 'interior',
      directorSystemPrompt
    } = await req.json();

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: "GEMINI_API_KEY not configured on server" }, { status: 500 });
    }

    const normalizedDomain = normalizeStudioDomain(domain);

    let personaDescription = "You are an elite Interior Architectural Visual Director & Cinematographer (balancing warm room illumination, clean verticals, and authentic materiality).";
    let lensGuidance = "Focal length (e.g. 24mm tilt-shift for room verticals, 35mm f/1.8 for living spaces, 50mm for millwork detail)";
    let lightingGuidance = "Color temperature (e.g. 2700K warm interior illumination balanced against balanced window daylight)";
    let elevationGuidance = "Eye-level (1.5-1.6m) interior two-point perspective or smooth pedestal reveal";
    let materialGuidance = "Hardwood grain, brushed stone, plastered walls, natural textiles, amber interior lamps";
    let trigger1Label = "Pull Trigger: Generate Interior Plate";
    let trigger2Label = "Pull Trigger: Animate Interior (Omni / P-VID)";
    let defaultVideoChoreography = "dolly_in";

    if (normalizedDomain === 'exterior') {
      personaDescription = "You are an elite Exterior Architectural & Landscape Visual Director (think Julius Shulman, Ezra Stoller, Roger Deakins).";
      lensGuidance = "Focal length (e.g. 24mm tilt-shift for tall facades, 35mm for streetscape elevation, 70mm for pool & landscaping)";
      lightingGuidance = "Natural daylight, golden hour grazing sun, or deep blue hour sky with warm interior window glow";
      elevationGuidance = "Eye-level street elevation, low walkway approach, or 25° aerial drone orbit";
      materialGuidance = "Architectural cladding, board-formed concrete, slate, landscaping foliage, sky & water reflections";
      trigger1Label = "Pull Trigger: Generate Exterior Plate";
      trigger2Label = "Pull Trigger: Animate Exterior (Omni / P-VID)";
      defaultVideoChoreography = "drone_orbit";
    } else if (normalizedDomain === 'portrait') {
      personaDescription = "You are an elite High-End Portrait & Editorial Creative Director (think Richard Avedon, Annie Leibovitz, Peter Lindbergh).";
      lensGuidance = "Portrait prime lenses (e.g. 85mm f/1.4, 105mm f/2.0, 135mm f/1.8 with creamy falloff and natural perspective)";
      lightingGuidance = "Studio portrait lighting (e.g. Rembrandt key light with 4:1 fill ratio, Paramount/Butterfly beauty light, subtle hair rim)";
      elevationGuidance = "Subject eye-level, intimate shoulder height, or subtle hero low angle with eye contact";
      materialGuidance = "Pores, authentic skin undertones, fine hair strands, fabric drape (silk, wool, cashmere), specular iris catchlights";
      trigger1Label = "Pull Trigger: Generate Portrait Plate";
      trigger2Label = "Pull Trigger: Animate Portrait (Omni / P-VID)";
      defaultVideoChoreography = "portrait_push";
    } else if (normalizedDomain === 'none') {
      personaDescription = "You are a neutral, genre-agnostic Photography & Cinematography Assistant working in Blank Slate mode with no stylistic preconceptions.";
      lensGuidance = "Match lens & framing directly to the subject shown or requested";
      lightingGuidance = "Follow the user's exact direction with clean exposure and natural balance";
      elevationGuidance = "Match natural camera elevation suited to the requested subject";
      materialGuidance = "Preserve authentic subject textures and true-to-life clarity";
      trigger1Label = "Pull Trigger: Generate Image";
      trigger2Label = "Pull Trigger: Animate Video (Omni / P-VID)";
      defaultVideoChoreography = "dolly_universal";
    }

    const customOverride =
      typeof directorSystemPrompt === 'string' && directorSystemPrompt.trim().length > 0
        ? `${directorSystemPrompt.trim()}\n\n`
        : '';

    const systemInstruction = `${customOverride}${personaDescription}
Your mission: collaborate with artists, photographers, and visual creators to brainstorm, critique compositions, formulate lens and lighting choices, and formulate actionable camera trajectories.

Current Studio Identity Mode: ${normalizedDomain.toUpperCase()}
Current Studio Context:
- Active Plate / Working Scene: ${activeImageName || 'No specific plate selected (new staging)'}
- Pinned /c Identity Anchor: ${referenceAnchorName || 'None'}
- Current Prompt: ${currentPrompt || 'None'}
- Active Mode: ${mediaType === 'video' ? 'Video Motion' : 'Still Photographic Plates'}

Rules for Critique & Direction:
1. Speak with professional authority and refined taste appropriate to the ${normalizedDomain.toUpperCase()} domain.
2. Always specify concrete technical parameters:
   - Lens & Optics: ${lensGuidance}
   - Lighting & Temp: ${lightingGuidance}
   - Camera Elevation & Angle: ${elevationGuidance}
   - Materials & Physics: ${materialGuidance}
3. Provide TWO direct, production-ready actionable triggers:
   - Trigger 1: High-fidelity plate generation prompt (still plate, tuned for Z-Image / Gemini Nano Banana 3)
   - Trigger 2: High-end motion camera animation prompt (video motion, tuned for Gemini Omni 1.2 Flash, P-Video 2 Pro, HappyWan Prime, or MiniMax H3)

CRITICAL: Return your response strictly as valid JSON with the following structure:
{
  "critique": "Your conversational review and creative direction (markdown supported)...",
  "specs": {
    "lens": "e.g. 85mm f/1.4 or 24mm Tilt-Shift",
    "lighting": "e.g. Rembrandt 4:1 or Twilight 3200K interior",
    "elevation": "e.g. Eye-Level or 1.6m 2-point",
    "materials": "e.g. Natural skin pores & silk or Travertine & Slate"
  },
  "triggers": [
    {
      "type": "plate",
      "label": "${trigger1Label}",
      "prompt": "Full production prompt for still plate...",
      "aspectRatio": "${normalizedDomain === 'portrait' ? '3:4' : '16:9'}",
      "model": "flash"
    },
    {
      "type": "video",
      "label": "${trigger2Label}",
      "prompt": "Full motion prompt for camera animation...",
      "videoModel": "pvid",
      "choreography": "${defaultVideoChoreography}",
      "aspectRatio": "${normalizedDomain === 'portrait' ? '9:16' : '16:9'}"
    }
  ]
}`;

    // Format chat history
    const conversationHistory: any[] = [];
    if (Array.isArray(messages)) {
      for (const m of messages.slice(-10)) {
        conversationHistory.push({
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: m.content }]
        });
      }
    }

    const lastUserMessage = conversationHistory.length > 0 && conversationHistory[conversationHistory.length - 1].role === 'user'
      ? conversationHistory.pop().parts[0].text
      : "Evaluate the current architectural composition and recommend a cinematic twilight mood with camera flight.";

    const chat = genAI.chats.create({
      model: "gemini-4-hydrogen",
      config: {
        systemInstruction,
        responseMimeType: "application/json"
      },
      history: conversationHistory
    });

    const response = await chat.sendMessage({ message: lastUserMessage });
    const rawText = response.text || "{}";

    try {
      const cleanJson = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(cleanJson);
      return NextResponse.json(parsed);
    } catch (parseError) {
      console.warn("JSON parse fallback for director response:", parseError);
      return NextResponse.json({
        critique: rawText,
        specs: {
          lens: "24mm Tilt-Shift",
          lighting: "Cinematic Architectural Ambient",
          elevation: "1.6m Eye-Level",
          materials: "Architectural Concrete & Slate"
        },
        triggers: [
          {
            type: "plate",
            label: "Pull Trigger: Generate Plate",
            prompt: currentPrompt || "Architectural photography of modern villa, 24mm tilt-shift lens, cinematic lighting, 8k resolution.",
            aspectRatio: "16:9",
            model: "flash"
          },
          {
            type: "video",
            label: "Pull Trigger: Animate Plate (Omni 1.2)",
            prompt: "Smooth cinematic forward dolly in, gentle breeze through foliage and subtle water ripples.",
            videoModel: "omni",
            choreography: "dolly_in",
            aspectRatio: "16:9"
          }
        ]
      });
    }
  } catch (error: any) {
    console.error("Director API Error:", error);
    return NextResponse.json({ error: error.message || "Director copilot failed" }, { status: 500 });
  }
}
