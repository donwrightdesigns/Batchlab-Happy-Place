import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/api-guard";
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

// Pin an explicit budget so the platform default timeout does not cut the
// upstream call short while it is still billing.
export const maxDuration = 300;
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const guard = await requireUser(req, { tier: "generation", cost: 5 });
    if (!guard.ok) return guard.response;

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
      endFrameBase64,
      endFrameMimeType,
      extraVideoFrames,
      videoDuration,
      videoResolution,
      generateAudio,
      enableThinking,
      enablePromptExpansion,
      videoGenerationMode,
      videoSeed,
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

    const isPVideoSelected =
      videoModel === 'pvid' ||
      videoModel === 'p-video' ||
      videoModel.includes('p-video') ||
      videoModel.includes('pruna');

    // 1. Optional legacy P-Video webhook when P_VIDEO_API_KEY is explicitly configured
    if (isPVideoSelected && (process.env.P_VIDEO_API_KEY || process.env.P_VIDEO_KEY)) {
      const pvidRes = await generatePVideo({
        prompt: motionPrompt,
        base64Data,
        mimeType,
        endFrameBase64,
        endFrameMimeType,
        extraVideoFrames,
        duration: videoDuration,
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
        } catch {
          return NextResponse.json({
            url: pvidRes.url,
            modelUsed: 'p-video-turbo'
          });
        }
      }
    }

    // 2. SpicyAPI Video Suite (P-Video 2 Pro, MiniMax H3, Seeddance 2.5, HappyWan Prime)
    const isSpicy =
      isPVideoSelected ||
      videoModel === 'h3' ||
      videoModel === 'seed' ||
      videoModel === 'wan3' ||
      videoModel.includes('minimax') ||
      videoModel.includes('seedance') ||
      videoModel.includes('happywan') ||
      videoModel.includes('wan');

    if (isSpicy) {
      const spicyRes = await generateSpicyVideo({
        prompt: motionPrompt,
        base64Data,
        mimeType,
        endFrameBase64,
        endFrameMimeType,
        extraVideoFrames,
        duration: videoDuration,
        model: videoModel,
        aspectRatio,
        resolution: videoResolution || resolution,
        generateAudio,
        enableThinking,
        enablePromptExpansion,
        generationMode: videoGenerationMode,
        seed: typeof videoSeed === 'number' ? videoSeed : null,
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

    // 3. Official Gemini Omni 1.2 Native Video Generation via Interactions API
    const targetAspect = aspectRatio === '9:16' ? '9:16' : '16:9';

    const inputParts: any[] = [];
    const MAX_OMNI_IMAGES = 6;
    let omniImageCount = 0;

    if (base64Data) {
      inputParts.push({
        type: "image",
        mime_type: mimeType || "image/jpeg",
        data: base64Data
      });
      omniImageCount++;
    }

    const safeExtraFrames = Array.isArray(extraVideoFrames) ? extraVideoFrames : [];
    const reserveForEndFrame = endFrameBase64 ? 1 : 0;
    for (const frame of safeExtraFrames) {
      if (omniImageCount >= MAX_OMNI_IMAGES - reserveForEndFrame) break;
      const raw = frame?.base64;
      if (!raw) continue;
      const fMime = frame.mimeType || (raw.match(/data:([^;]+);base64,/)?.[1]) || "image/jpeg";
      const fData = raw.includes(",") ? raw.split(",")[1] : raw;
      if (!fData) continue;
      inputParts.push({
        type: "image",
        mime_type: fMime,
        data: fData
      });
      omniImageCount++;
    }

    if (endFrameBase64 && omniImageCount < MAX_OMNI_IMAGES) {
      const endMime =
        endFrameMimeType ||
        (endFrameBase64.match(/data:([^;]+);base64,/)?.[1]) ||
        "image/jpeg";
      const endData = endFrameBase64.includes(",")
        ? endFrameBase64.split(",")[1]
        : endFrameBase64;
      if (endData) {
        inputParts.push({
          type: "image",
          mime_type: endMime,
          data: endData
        });
        omniImageCount++;
      }
    }

    // Include /c Reference Anchor if supplied
    if (referenceAnchor?.base64 && omniImageCount < MAX_OMNI_IMAGES) {
      inputParts.push({
        type: "image",
        mime_type: referenceAnchor.mimeType || "image/jpeg",
        data: referenceAnchor.base64.includes(",") ? referenceAnchor.base64.split(",")[1] : referenceAnchor.base64
      });
      omniImageCount++;
      const anchorPrefix =
        isBlankSlate && typeof promptInjections?.videoReferenceAnchorPrefix !== 'string'
          ? ''
          : pickInjection(promptInjections, 'videoReferenceAnchorPrefix').trim();
      if (anchorPrefix) {
        motionPrompt = `${anchorPrefix} ${motionPrompt}`.trim();
      }
    }

    if (endFrameBase64 && safeExtraFrames.length === 0) {
      motionPrompt = `Interpolate smoothly from the first image (starting keyframe) to the second image (ending keyframe). ${motionPrompt}`.trim();
    } else if (endFrameBase64 && safeExtraFrames.length > 0) {
      motionPrompt = `Begin from the first image, incorporate the middle storyboard reference frames, and conclude cleanly on the final ending keyframe image. ${motionPrompt}`.trim();
    } else if (safeExtraFrames.length > 0) {
      motionPrompt = `Use all ${omniImageCount} provided reference images together in the generated video sequence. ${motionPrompt}`.trim();
    }

    inputParts.push({
      type: "text",
      text: motionPrompt
    });

    const responseFormat: Record<string, any> = {
      type: 'video',
      aspect_ratio: targetAspect
    };
    const rawOmniRes = String(videoResolution || resolution || '').trim().toLowerCase();
    const mappedOmniRes =
      ['360p', '720p', '1080p', '4k'].includes(rawOmniRes)
        ? rawOmniRes
        : rawOmniRes === '2k'
          ? '1080p'
          : rawOmniRes === '1k'
            ? '720p'
            : undefined;
    if (mappedOmniRes) {
      responseFormat.resolution = mappedOmniRes;
    }
    if (videoDuration && String(videoDuration).toLowerCase() !== 'auto') {
      const sec = parseInt(String(videoDuration).replace(/[^\d]/g, ''), 10);
      if (!Number.isNaN(sec) && sec >= 3 && sec <= 15) {
        const clampedSec = endFrameBase64 ? Math.min(10, sec) : sec;
        responseFormat.duration = `${clampedSec}s`;
      }
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-omni-1.2-flash',
      input: inputParts.length === 1 && !base64Data ? motionPrompt : inputParts,
      background: false,
      store: false,
      stream: false,
      response_format: responseFormat
    }, { timeout: 300000 });

    const videoPart = interaction.output_video;
    if (videoPart && videoPart.data) {
      const mime = videoPart.mime_type || 'video/mp4';
      return NextResponse.json({
        base64: `data:${mime};base64,${videoPart.data}`,
        modelUsed: `gemini-omni-1.2-flash (${videoModel.toUpperCase()})`
      });
    }

    // If interaction returned text or pending status
    if (interaction.status === 'in_progress' || interaction.status === 'pending') {
      return NextResponse.json({
        operationName: interaction.id,
        pending: true,
        message: "Video rendering in progress with Gemini Omni 1.2.",
        modelUsed: 'gemini-omni-1.2-flash'
      });
    }

    throw new Error("Gemini Omni 1.2 completed without producing video data");
  } catch (error: any) {
    console.error("Video Generation Route Error:", error);
    return NextResponse.json({ 
      error: error.message || "Failed to generate video plate" 
    }, { status: 500 });
  }
}
