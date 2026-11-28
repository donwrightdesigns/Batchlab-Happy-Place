import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { generateSpicyVideo } from "@/lib/spicy-server";
import { generatePVideo } from "@/lib/pvideo";
import { normalizeStudioDomain } from "@/lib/gemini";
import { applyPromptTemplate, pickInjection } from "@/lib/prompts";

const ai = new GoogleGenAI({ 
  apiKey: process.env.GEMINI_API_KEY || "",
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build'
    }
  }
});

export async function POST(req: NextRequest) {
  try {
    const { 
      prompt, 
      base64Data, 
      mimeType, 
      resolution, 
      aspectRatio, 
      videoModel = 'omni',
      choreography,
      referenceAnchor,
      domain = 'interior',
      spicyApiKey,
      promptInjections
    } = await req.json();

    if (!process.env.GEMINI_API_KEY && !process.env.P_VIDEO_API_KEY && !spicyApiKey) {
      return NextResponse.json({ error: "No video API keys configured on server" }, { status: 500 });
    }

    const normalizedDomain = normalizeStudioDomain(domain);
    const isBlankSlate = normalizedDomain === 'none';

    // Build enriched cinematographic motion prompt based strictly on domain
    let motionPrompt = (prompt || '').trim();
    if (!motionPrompt) {
      if (normalizedDomain === 'portrait') {
        motionPrompt = pickInjection(promptInjections, 'videoFallbackPortrait');
      } else if (normalizedDomain === 'exterior') {
        motionPrompt = pickInjection(promptInjections, 'videoFallbackExterior');
      } else if (normalizedDomain === 'none') {
        motionPrompt = pickInjection(promptInjections, 'videoFallbackNone');
      } else {
        motionPrompt = pickInjection(promptInjections, 'videoFallbackInterior');
      }
    }

    if (choreography) {
      const choreoKey =
        normalizedDomain === 'portrait'
          ? 'videoChoreographyPortrait'
          : normalizedDomain === 'exterior'
            ? 'videoChoreographyExterior'
            : normalizedDomain === 'none'
              ? 'videoChoreographyNone'
              : 'videoChoreographyInterior';
      const choreoLine = applyPromptTemplate(pickInjection(promptInjections, choreoKey), {
        choreography
      }).trim();
      if (choreoLine) {
        motionPrompt = motionPrompt ? `${motionPrompt} ${choreoLine}` : choreoLine;
      }
    }

    // 1. Try P-Video Turbo Engine if pvid or p-video is selected
    if (videoModel === 'pvid' || videoModel === 'p-video' || videoModel.includes('p-video')) {
      const pvidRes = await generatePVideo({
        prompt: motionPrompt,
        base64Data,
        mimeType,
        aspectRatio,
        resolution,
        choreographySnippet: choreography,
        referenceAnchorBase64: referenceAnchor?.base64,
        domain
      });

      if (pvidRes.base64) {
        return NextResponse.json({
          base64: pvidRes.base64,
          modelUsed: 'p-video-turbo'
        });
      }

      if (pvidRes.url) {
        try {
          const videoFetch = await fetch(pvidRes.url);
          if (videoFetch.ok) {
            const buffer = await videoFetch.arrayBuffer();
            const b64 = Buffer.from(buffer).toString('base64');
            return NextResponse.json({
              base64: `data:video/mp4;base64,${b64}`,
              modelUsed: 'p-video-turbo',
              videoUrl: pvidRes.url
            });
          }
        } catch (e) {
          return NextResponse.json({
            url: pvidRes.url,
            modelUsed: 'p-video-turbo'
          });
        }
      }
    }

    // 2. Try SpicyAPI if H3, Seeddance, or WAN 3.0 is selected
    const isSpicy = videoModel === 'h3' || videoModel === 'seed' || videoModel === 'wan3' ||
      videoModel.includes('minimax') || videoModel.includes('seedance') || videoModel.includes('wan');

    if (isSpicy) {
      const spicyRes = await generateSpicyVideo({
        prompt: motionPrompt,
        base64Data,
        mimeType,
        model: videoModel,
        aspectRatio,
        resolution,
        choreographySnippet: choreography,
        referenceAnchorBase64: referenceAnchor?.base64,
        customApiKey: spicyApiKey
      });

      if (spicyRes.base64) {
        return NextResponse.json({
          base64: spicyRes.base64,
          modelUsed: spicyRes.modelUsed
        });
      }

      if (spicyRes.url) {
        // Fetch and convert URL to base64 for seamless client playback
        try {
          const videoFetch = await fetch(spicyRes.url);
          if (videoFetch.ok) {
            const buffer = await videoFetch.arrayBuffer();
            const b64 = Buffer.from(buffer).toString('base64');
            return NextResponse.json({
              base64: `data:video/mp4;base64,${b64}`,
              modelUsed: spicyRes.modelUsed,
              videoUrl: spicyRes.url
            });
          }
        } catch (e) {
          console.warn("Could not convert SpicyAPI URL to base64, returning URL directly:", e);
          return NextResponse.json({
            url: spicyRes.url,
            modelUsed: spicyRes.modelUsed
          });
        }
      }

      const status =
        spicyRes.statusCode === 401 ||
        spicyRes.statusCode === 402 ||
        spicyRes.statusCode === 403 ||
        spicyRes.statusCode === 429 ||
        (spicyRes.statusCode && spicyRes.statusCode >= 500)
          ? spicyRes.statusCode
          : 400;
      return NextResponse.json({
        error: `SpicyAPI Video (${videoModel}) error: ${spicyRes.error || 'Unknown error'}`
      }, { status });
    }

    // 2. Official Gemini Omni 1.1 Native Video Generation via Interactions API
    const targetAspect = aspectRatio === '9:16' ? '9:16' : '16:9';

    const inputParts: any[] = [];
    if (base64Data) {
      inputParts.push({
        type: "image",
        mime_type: mimeType || "image/jpeg",
        data: base64Data
      });
    }

    // Include /c Reference Anchor if supplied
    if (referenceAnchor?.base64) {
      inputParts.push({
        type: "image",
        mime_type: referenceAnchor.mimeType || "image/jpeg",
        data: referenceAnchor.base64.includes(",") ? referenceAnchor.base64.split(",")[1] : referenceAnchor.base64
      });
      const anchorPrefix =
        isBlankSlate && typeof promptInjections?.videoReferenceAnchorPrefix !== 'string'
          ? ''
          : pickInjection(promptInjections, 'videoReferenceAnchorPrefix').trim();
      if (anchorPrefix) {
        motionPrompt = `${anchorPrefix} ${motionPrompt}`.trim();
      }
    }

    inputParts.push({
      type: "text",
      text: motionPrompt
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-omni-1.1-flash',
      input: inputParts.length === 1 && !base64Data ? motionPrompt : inputParts,
      background: false,
      store: false,
      stream: false,
      response_format: {
        type: 'video',
        aspect_ratio: targetAspect
      }
    }, { timeout: 300000 });

    const videoPart = interaction.output_video;
    if (videoPart && videoPart.data) {
      const mime = videoPart.mime_type || 'video/mp4';
      return NextResponse.json({
        base64: `data:${mime};base64,${videoPart.data}`,
        modelUsed: `gemini-omni-1.1-flash (${videoModel.toUpperCase()})`
      });
    }

    // If interaction returned text or pending status
    if (interaction.status === 'in_progress' || interaction.status === 'pending') {
      return NextResponse.json({
        operationName: interaction.id,
        pending: true,
        message: "Video rendering in progress with Gemini Omni 1.1.",
        modelUsed: 'gemini-omni-1.1-flash'
      });
    }

    throw new Error("Gemini Omni 1.1 completed without producing video data");
  } catch (error: any) {
    console.error("Video Generation Route Error:", error);
    return NextResponse.json({ 
      error: error.message || "Failed to generate video plate" 
    }, { status: 500 });
  }
}
