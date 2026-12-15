import { GoogleGenAI, ImageReferenceType } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/api-guard";
import { 
  isSpicyModel,
  isSpicyT2IModel, 
  isSpicyI2IModel,
  resolveSpicyEditModel,
  resolveSpicyT2IModel
} from "@/lib/spicy";
import {
  generateSpicyVideo,
  generateSpicyImage,
  editSpicyImage
} from "@/lib/spicy-server";
import { generatePVideo } from "@/lib/pvideo";
import { normalizeStudioDomain } from "@/lib/gemini";
import {
  applyPromptTemplate,
  pickInjection,
  type PromptInjectionsConfig
} from "@/lib/prompts";

const genAI = new GoogleGenAI({ 
  apiKey: process.env.GEMINI_API_KEY || "",
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build'
    }
  }
});

// Dedicated v1beta client for Nano Banana 3 hard binary mask inpainting
const genAIBeta = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || "",
  apiVersion: "v1beta",
  httpOptions: {
    timeout: 300_000,
    headers: {
      'User-Agent': 'aistudio-build'
    }
  }
});

function resolveSpicyHttpStatus(statusCode?: number, errorMessage?: string): number {
  const msg = (errorMessage || '').toLowerCase();
  if (
    msg.includes('upload verification is busy') ||
    msg.includes('too many pending uploads') ||
    msg.includes('retry shortly') ||
    msg.includes('temporarily') ||
    msg.includes('overloaded')
  ) {
    return statusCode === 429 ? 429 : 503;
  }
  if (
    statusCode === 401 ||
    statusCode === 402 ||
    statusCode === 403 ||
    statusCode === 408 ||
    statusCode === 409 ||
    statusCode === 413 ||
    statusCode === 423 ||
    statusCode === 425 ||
    statusCode === 429 ||
    (statusCode && statusCode >= 500)
  ) {
    return statusCode;
  }
  return 400;
}

// Pin an explicit budget so the platform default timeout does not cut the
// upstream call short while it is still billing.
export const maxDuration = 300;
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const guard = await requireUser(req, { tier: "generation", cost: 3 });
    if (!guard.ok) return guard.response;

    const { 
      base64Data, 
      mimeType, 
      prompt, 
      resolution, 
      model, 
      selectedModel: reqSelectedModel,
      aspectRatio, 
      systemInstruction, 
      opMode, 
      mediaType, 
      veoOption,
      videoModel = 'omni',
      choreography,
      referenceAnchor,
      imageModelOption,
      characterContextImages,
      domain = 'interior',
      spicyApiKey,
      spicySize,
      spicyQuality,
      maxContextImages = 10,
      swapMode = false,
      dressUpMode = false,
      thinkingLevel = 'medium',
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
      maskBase64,
      promptInjections
    }: {
      promptInjections?: Partial<PromptInjectionsConfig>;
      [key: string]: any;
    } = await req.json();

    const normalizedDomain = normalizeStudioDomain(domain);
    const isBlankSlate = normalizedDomain === 'none';

    if (!process.env.GEMINI_API_KEY && !process.env.P_VIDEO_API_KEY && !spicyApiKey) {
      return NextResponse.json({ error: "No AI API keys configured on server" }, { status: 500 });
    }

    // Video Mode using P-Video, Gemini Omni 1.2 Flash & SpicyAPI Video Suite
    if (mediaType === 'video') {
      const activeVideoModel = videoModel || (veoOption as string) || 'omni';
      const targetAspect = aspectRatio === 'auto' ? '16:9' : (aspectRatio === '9:16' ? '9:16' : '16:9');
      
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
        activeVideoModel === 'pvid' ||
        activeVideoModel === 'p-video' ||
        activeVideoModel.includes('p-video') ||
        activeVideoModel.includes('pruna');

      // Use legacy direct P-Video webhook only when explicitly configured with P_VIDEO_API_KEY
      if (isPVideoSelected && (process.env.P_VIDEO_API_KEY || process.env.P_VIDEO_KEY)) {
        const pvidRes = await generatePVideo({
          prompt: motionPrompt,
          base64Data,
          mimeType,
          endFrameBase64,
          endFrameMimeType,
          extraVideoFrames,
          duration: videoDuration,
          model: 'pvid',
          aspectRatio: targetAspect,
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
                modelUsed: 'p-video-turbo'
              });
            }
          } catch (e) {
            console.warn("Could not buffer P-Video URL, checking SpicyAPI:", e);
          }
        }
      }

      // Check SpicyAPI video models (P-Video 2 Pro, MiniMax H3, Seeddance 2.5, HappyWan Prime)
      const isSpicyVideo =
        isPVideoSelected ||
        activeVideoModel === 'h3' ||
        activeVideoModel === 'seed' ||
        activeVideoModel === 'wan3' ||
        activeVideoModel.includes('minimax') ||
        activeVideoModel.includes('seedance') ||
        activeVideoModel.includes('happywan') ||
        activeVideoModel.includes('wan');

      if (isSpicyVideo) {
        const spicyRes = await generateSpicyVideo({
          prompt: motionPrompt,
          base64Data,
          mimeType,
          endFrameBase64,
          endFrameMimeType,
          extraVideoFrames,
          duration: videoDuration,
          model: activeVideoModel,
          aspectRatio: aspectRatio || targetAspect,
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
          try {
            const videoFetch = await fetch(spicyRes.url);
            if (videoFetch.ok) {
              const buffer = await videoFetch.arrayBuffer();
              const b64 = Buffer.from(buffer).toString('base64');
              return NextResponse.json({
                base64: `data:video/mp4;base64,${b64}`,
                modelUsed: spicyRes.modelUsed
              });
            }
          } catch (e) {
            console.warn("Could not buffer SpicyAPI video URL:", e);
            return NextResponse.json({
              error: `Failed to download SpicyAPI video output (${activeVideoModel}).`
            }, { status: 502 });
          }
        }

        const status = resolveSpicyHttpStatus(spicyRes.statusCode, spicyRes.error);
        return NextResponse.json({
          error: `SpicyAPI Video (${spicyRes.modelUsed || activeVideoModel}) error: ${spicyRes.error || 'Unknown error'}`
        }, { status });
      }

      // Native Gemini Omni 1.2 Video Generation (supports 1st->Last keyframe interpolation + up to 6 storyboard images)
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

      if (referenceAnchor?.base64 && omniImageCount < MAX_OMNI_IMAGES) {
        const refRaw = referenceAnchor.base64;
        const refMime = referenceAnchor.mimeType || (refRaw.match(/data:([^;]+);base64,/)?.[1]) || "image/jpeg";
        const refData = refRaw.includes(",") ? refRaw.split(",")[1] : refRaw;
        inputParts.push({
          type: "image",
          mime_type: refMime,
          data: refData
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
          // Omni 1.2 keyframe interpolation supports 3s-10s
          const clampedSec = endFrameBase64 ? Math.min(10, sec) : sec;
          responseFormat.duration = `${clampedSec}s`;
        }
      }

      const interaction = await genAI.interactions.create({
        model: 'gemini-omni-1.2-flash',
        input: inputParts.length === 1 && !base64Data ? motionPrompt : inputParts,
        background: false,
        store: false,
        stream: false,
        response_format: responseFormat
      }, { timeout: 300000 });

      const videoPart = interaction.output_video;
      if (videoPart && videoPart.data) {
        const vMime = videoPart.mime_type || 'video/mp4';
        return NextResponse.json({
          base64: `data:${vMime};base64,${videoPart.data}`,
          modelUsed: `gemini-omni-1.2-flash (${activeVideoModel.toUpperCase()})`
        });
      }

      if (interaction.status === 'in_progress' || interaction.status === 'pending') {
        return NextResponse.json({
          operationName: interaction.id,
          pending: true,
          message: "Video rendering in progress with Gemini Omni 1.2.",
          modelUsed: 'gemini-omni-1.2-flash'
        });
      }

      throw new Error("Gemini Omni 1.2 completed without producing video data");
    }

    // Image Mode (SpicyAPI & Gemini Nano Banana 3 / Classic 2.1 / Draft Suite)
    // Preserve explicit gemini-nano-banana-2.1 while migrating older preview aliases to Nano Banana 3
    let normalizedModel = reqSelectedModel || model;
    if (
      normalizedModel === 'gemini-3.1-flash-image' ||
      normalizedModel === 'gemini-3.1-flash-image-preview'
    ) {
      normalizedModel = 'gemini-nano-banana-3';
    }
    const activeStillModel =
      normalizedModel ||
      (imageModelOption === 'lite' ? 'gemini-3.1-flash-lite-image' : 'gemini-nano-banana-3');
    const selectedModel = activeStillModel.startsWith('gemini')
      ? activeStillModel
      : imageModelOption === 'lite'
        ? 'gemini-3.1-flash-lite-image'
        : 'gemini-nano-banana-3';

    const isSvgPlaceholderPayload =
      typeof base64Data === 'string' &&
      (base64Data.startsWith('PHN2Zy') ||
        base64Data.startsWith('data:image/svg') ||
        mimeType === 'image/svg+xml');
    const cleanInputBase64 = isSvgPlaceholderPayload ? '' : base64Data;
    const isEditMode = opMode === 'edit' && Boolean(cleanInputBase64);
    const isCreateRequest = opMode === 'create' || !cleanInputBase64;
    const isNanoProFamily =
      selectedModel === 'gemini-nano-banana-3' || selectedModel === 'gemini-nano-banana-2.1';

    // Construct a clean prompt string
    const cleanPrompt = prompt ? prompt.trim() : "";
    const fallbackEditPrompt =
      isBlankSlate && typeof promptInjections?.emptyPromptFallback !== 'string'
        ? ""
        : pickInjection(promptInjections, 'emptyPromptFallback').trim();
    const finalUserPrompt = cleanPrompt || fallbackEditPrompt;

    // Aspect Ratio & Dimensions Sanitization
    const rawRatio = (aspectRatio || '').toString().trim().toLowerCase();
    const isAutoRatio = !rawRatio || rawRatio === 'auto' || rawRatio === 'default' || rawRatio === 'original';

    const ALLOWED_GEMINI_RATIOS = new Set(
      isNanoProFamily
        ? ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9', '1:4', '1:8', '4:1', '8:1']
        : ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9']
    );

    const RATIO_MAP: Record<string, string> = {
      '2:1': '16:9'
    };

    let targetGeminiRatio: string | undefined = undefined;
    if (!isAutoRatio) {
      const mapped = RATIO_MAP[rawRatio] || rawRatio;
      if (ALLOWED_GEMINI_RATIOS.has(mapped)) {
        targetGeminiRatio = mapped;
      }
    } else if (!base64Data || opMode === 'create') {
      // Default for text-to-image without a base image
      targetGeminiRatio = normalizedDomain === 'portrait' ? '3:4' : '16:9';
    }

    // Compute dimensions for SpicyAPI
    let spicyDim = spicySize;
    if (!spicyDim) {
      const is4K = resolution === '4K';
      const is2K = resolution === '2K';
      if (rawRatio === '1:1') spicyDim = is4K ? '4096x4096' : is2K ? '2048x2048' : '1024x1024';
      else if (rawRatio === '9:16') spicyDim = is4K ? '2160x3840' : is2K ? '1440x2560' : '1080x1920';
      else if (rawRatio === '16:9') spicyDim = is4K ? '3840x2160' : is2K ? '2560x1440' : '1920x1080';
      else if (rawRatio === '3:4') spicyDim = is4K || is2K ? '1536x2048' : '768x1024';
      else if (rawRatio === '4:3') spicyDim = is4K || is2K ? '2048x1536' : '1024x768';
      else spicyDim = is4K ? '3840x2160' : is2K ? '2560x1440' : '1024x1024';
    }

    let spicyWarning: string | null = null;

    const isExplicitSpicyModel = isSpicyModel(activeStillModel);

    // 1. Text-to-Image via SpicyAPI (Z-Image Spicy Pro / Qwen 2.1 Turbo / SeedDream 5.5 / GPT 2.6 Sunburst T2I)
    if (isCreateRequest && (isSpicyT2IModel(activeStillModel) || isExplicitSpicyModel)) {
      const spicyT2IModel = resolveSpicyT2IModel(activeStillModel);
      const spicyRes = await generateSpicyImage({
        prompt: finalUserPrompt,
        model: spicyT2IModel,
        size: spicyDim,
        resolution: resolution || '2K',
        quality: spicyQuality || 'high',
        aspectRatio: rawRatio,
        customApiKey: spicyApiKey
      });

      if (spicyRes.base64) {
        return NextResponse.json({
          base64: spicyRes.base64,
          modelUsed: spicyRes.modelUsed
        });
      }
      if (spicyRes.url) {
        try {
          const fetchImg = await fetch(spicyRes.url);
          if (fetchImg.ok) {
            const buf = await fetchImg.arrayBuffer();
            const b64 = Buffer.from(buf).toString('base64');
            return NextResponse.json({
              base64: `data:image/png;base64,${b64}`,
              modelUsed: spicyRes.modelUsed
            });
          }
        } catch (e) {
          console.warn("Could not buffer SpicyAPI image URL:", e);
          return NextResponse.json({
            error: `SpicyAPI (${activeStillModel}) generated an image URL that could not be fetched.`
          }, { status: 502 });
        }
      }

      const status = resolveSpicyHttpStatus(spicyRes.statusCode, spicyRes.error);
      const isAuthErr =
        spicyRes.statusCode === 401 ||
        spicyRes.statusCode === 403 ||
        spicyRes.error?.toLowerCase().includes("invalid api key") ||
        spicyRes.error?.toLowerCase().includes("unauthorized") ||
        spicyRes.error?.includes("authentication_error");
      const hint = isAuthErr
        ? `${spicyRes.error || "Invalid API Key"} — verify your SpicyAPI key in Config (⚙️)`
        : (spicyRes.error || "Unknown SpicyAPI error");
      return NextResponse.json({
        error: `SpicyAPI (${activeStillModel}) error: ${hint}`
      }, { status });
    }

    // Assemble up to maxContextImages (up to 14 for Nano Banana 3 / 2.1, 15 for GPT Sunburst, 10 for others)
    const maxAllowedCap = isNanoProFamily ? 14 : 15;
    const contextCap = Math.max(1, Math.min(Number(maxContextImages) || 10, maxAllowedCap));
    const activeContextImages = Array.isArray(characterContextImages)
      ? characterContextImages.filter((c: any) => c && (c.base64 || c.base64Data) && c.enabled !== false).slice(0, contextCap)
      : [];

    // 2. Image-to-Image / Edit Stills via SpicyAPI (GPT 2.6 Sunburst / Qwen 2.1 Turbo Edit / SeedDream 5.5 Edit)
    if (isEditMode && base64Data && (isSpicyI2IModel(activeStillModel) || isExplicitSpicyModel)) {
      const spicyEditModel = resolveSpicyEditModel(activeStillModel);
      if (!spicyEditModel) {
        return NextResponse.json({
          error: `The selected SpicyAPI model (${activeStillModel}) is Text-to-Image only. Please switch to SeedDream 5.5 Edit, GPT Sunburst, or Qwen 2.1 Edit in Config (⚙️) for image editing or character swap.`
        }, { status: 400 });
      }

      const spicyRefArray: string[] = [];
      if (referenceAnchor?.base64) {
        spicyRefArray.push(referenceAnchor.base64);
      }
      for (const ctx of activeContextImages) {
        const raw = ctx.base64 || ctx.base64Data;
        if (raw) spicyRefArray.push(raw);
      }

      const spicyOrderInstruction = pickInjection(promptInjections, 'spicySwapImageOrderInstruction');
      const spicyWardrobeOrderInstruction = pickInjection(
        promptInjections,
        'spicyWardrobeImageOrderInstruction'
      );

      const spicyRes = await editSpicyImage({
        prompt: finalUserPrompt,
        base64Data,
        mimeType,
        model: spicyEditModel,
        size: spicyDim,
        resolution: resolution || '2K',
        aspectRatio: rawRatio,
        quality: spicyQuality || 'high',
        referenceAnchorBase64: referenceAnchor?.base64 || spicyRefArray[0],
        referenceImagesBase64: spicyRefArray.slice(0, contextCap),
        swapMode: Boolean(swapMode),
        swapOrderInstruction: spicyOrderInstruction,
        dressUpMode: Boolean(dressUpMode),
        wardrobeOrderInstruction: spicyWardrobeOrderInstruction,
        maskBase64: typeof maskBase64 === 'string' && maskBase64.length > 0 ? maskBase64 : undefined,
        customApiKey: spicyApiKey
      });

      if (spicyRes.base64) {
        return NextResponse.json({
          base64: spicyRes.base64,
          modelUsed: spicyRes.modelUsed
        });
      }
      if (spicyRes.url) {
        try {
          const fetchImg = await fetch(spicyRes.url);
          if (fetchImg.ok) {
            const buf = await fetchImg.arrayBuffer();
            const b64 = Buffer.from(buf).toString('base64');
            return NextResponse.json({
              base64: `data:image/png;base64,${b64}`,
              modelUsed: spicyRes.modelUsed
            });
          }
        } catch (e) {
          console.warn("Could not buffer SpicyAPI edit image URL:", e);
          return NextResponse.json({
            error: `SpicyAPI (${spicyEditModel}) returned an image URL that could not be fetched.`
          }, { status: 502 });
        }
      }

      // Strictly keep SpicyAPI requests on SpicyAPI — never silently fall back to Gemini safety filters
      const status = resolveSpicyHttpStatus(spicyRes.statusCode, spicyRes.error);
      const isAuthErr =
        spicyRes.statusCode === 401 ||
        spicyRes.statusCode === 403 ||
        spicyRes.error?.toLowerCase().includes("invalid api key") ||
        spicyRes.error?.toLowerCase().includes("unauthorized") ||
        spicyRes.error?.includes("authentication_error");
      const hint = isAuthErr
        ? `${spicyRes.error || "Invalid API Key"} — verify your SpicyAPI key in Config (⚙️)`
        : (spicyRes.error || "Unknown SpicyAPI error");

      return NextResponse.json({
        error: `SpicyAPI (${spicyEditModel}) error: ${hint}`
      }, { status });
    }

    // Build Gemini multimodal parts with dynamic Character Context Reference Images (up to 10)
    const parts: any[] = [];

    // 0. Prepend system instruction cleanly if supplied
    if (systemInstruction && systemInstruction.trim().length > 0) {
      parts.push({
        text: `[SYSTEM INSTRUCTION: ${systemInstruction.trim()}]`
      });
    }

    // 1. Inject /c Subject & Architectural Identity Anchor if provided (skip unrendered SVG placeholders)
    if (
      referenceAnchor?.base64 &&
      !referenceAnchor.base64.startsWith('data:image/svg') &&
      !referenceAnchor.base64.startsWith('PHN2Zy')
    ) {
      const refRaw = referenceAnchor.base64;
      const refMime = referenceAnchor.mimeType || (refRaw.match(/data:([^;]+);base64,/)?.[1]) || "image/jpeg";
      const refClean = refRaw.includes(",") ? refRaw.split(",")[1] : refRaw;

      const anchorKey =
        normalizedDomain === 'portrait' || swapMode
          ? 'anchorPortrait'
          : normalizedDomain === 'exterior'
            ? 'anchorExterior'
            : normalizedDomain === 'none'
              ? 'anchorNone'
              : 'anchorInterior';

      const anchorHeader = applyPromptTemplate(pickInjection(promptInjections, anchorKey), {
        name: referenceAnchor.name || (normalizedDomain === 'portrait' || swapMode ? 'Subject Anchor' : 'Structural Anchor')
      }).trim();

      if (anchorHeader) {
        parts.push({ text: anchorHeader });
      }
      parts.push({
        inlineData: {
          data: refClean,
          mimeType: refMime
        }
      });
    }

    // 2. Inject Reference Pool (Clothing refs in Dress-Up mode, or Character refs in Swap/Photo mode)
    if (activeContextImages.length > 0) {
      const poolKey = dressUpMode
        ? 'wardrobePoolHeader'
        : swapMode
          ? 'characterPoolSwapHeader'
          : 'characterPoolConsistencyHeader';
      const poolTpl = pickInjection(promptInjections, poolKey);
      const poolHeader = applyPromptTemplate(poolTpl, {
        count: activeContextImages.length
      }).trim();

      if (poolHeader) {
        parts.push({ text: poolHeader });
      }

      for (let i = 0; i < activeContextImages.length; i++) {
        const ctx = activeContextImages[i];
        const raw = ctx.base64 || ctx.base64Data || "";
        const mType = ctx.mimeType || (raw.match(/data:([^;]+);base64,/)?.[1]) || "image/jpeg";
        const cleanBase64 = raw.includes(",") ? raw.split(",")[1] : raw;
        const defaultLabel = dressUpMode ? `Clothing Reference ${i + 1}` : `Reference Angle ${i + 1}`;
        const label = ctx.label || ctx.name || defaultLabel;

        parts.push({
          text: dressUpMode
            ? `[Clothing Reference ${i + 1} of ${activeContextImages.length}: ${label}]`
            : `[Identity Reference ${i + 1} of ${activeContextImages.length}: ${label}]`
        });
        parts.push({
          inlineData: {
            data: cleanBase64,
            mimeType: mType
          }
        });
      }
    }

    const hasBinaryMask = Boolean(
      isEditMode && cleanInputBase64 && typeof maskBase64 === 'string' && maskBase64.trim().length > 0
    );
    const cleanMaskBase64 = hasBinaryMask
      ? (maskBase64.includes(',') ? maskBase64.split(',')[1] : maskBase64)
      : '';

    // 3. Inject target photo if editing an existing photo
    if (isEditMode && cleanInputBase64) {
      if (activeContextImages.length > 0 && !hasBinaryMask) {
        const targetKey = dressUpMode
          ? 'wardrobeTargetCharacterHeader'
          : swapMode
            ? 'swapTargetSceneHeader'
            : 'consistencyTargetSceneHeader';
        const targetHeader = pickInjection(promptInjections, targetKey).trim();
        if (targetHeader) {
          parts.push({ text: targetHeader });
        }
      }
      parts.push({
        inlineData: {
          data: cleanInputBase64,
          mimeType: mimeType || "image/jpeg",
        },
        ...(hasBinaryMask
          ? { imageMetadata: { referenceType: ImageReferenceType.BASE_IMAGE } }
          : {})
      });
      if (hasBinaryMask && cleanMaskBase64) {
        parts.push({
          inlineData: {
            data: cleanMaskBase64,
            mimeType: "image/png"
          },
          imageMetadata: { referenceType: ImageReferenceType.MASK }
        });
      }
    }

    // 4. Inject User Prompt with Dress-Up / Swap / Character Consistency instructions
    if (activeContextImages.length > 0) {
      const directiveKey = dressUpMode
        ? 'wardrobeFinalDirectiveWrapper'
        : swapMode
          ? 'swapFinalDirectiveWrapper'
          : 'consistencyFinalDirectiveWrapper';
      const directiveTpl = pickInjection(promptInjections, directiveKey);
      const directiveText = directiveTpl.trim()
        ? applyPromptTemplate(directiveTpl, { prompt: finalUserPrompt }).trim()
        : finalUserPrompt;
      if (directiveText) {
        parts.push({ text: directiveText });
      }
    } else if (finalUserPrompt) {
      parts.push({ text: finalUserPrompt });
    }

    // Hard binary mask editing requires Nano Banana 3 on the dedicated v1beta client
    const effectiveGeminiModel = hasBinaryMask ? 'gemini-nano-banana-3' : selectedModel;
    const useNanoProConfig =
      effectiveGeminiModel === 'gemini-nano-banana-3' ||
      effectiveGeminiModel === 'gemini-nano-banana-2.1';

    // Configure imageConfig & thinkingConfig according to Nano Banana 3 / 2.1 specs
    const config: any = {};
    const targetSize = resolution === '4K' ? '4K' : resolution === '2K' ? '2K' : '1K';

    if (useNanoProConfig) {
      config.imageConfig = { imageSize: targetSize };
      if (targetGeminiRatio) {
        config.imageConfig.aspectRatio = targetGeminiRatio;
      }
      const normalizedThinking =
        String(thinkingLevel).toLowerCase() === 'minimal'
          ? 'MINIMAL'
          : String(thinkingLevel).toLowerCase() === 'high'
            ? 'HIGH'
            : 'MEDIUM';
      config.thinkingConfig = {
        thinkingLevel: normalizedThinking
      };
    } else if (targetGeminiRatio) {
      config.imageConfig = { aspectRatio: targetGeminiRatio };
    }

    const generationParams: any = {
      model: effectiveGeminiModel,
      contents: parts,
      config,
    };

    let result: any;
    try {
      const activeClient = hasBinaryMask ? genAIBeta : genAI;
      result = await activeClient.models.generateContent(generationParams);
    } catch (geminiError: any) {
      console.error("Gemini Image API Error:", geminiError);
      if (spicyWarning) {
        throw new Error(`${spicyWarning} Additionally, Gemini fallback failed: ${geminiError.message}`);
      }
      throw geminiError;
    }

    if (result.promptFeedback?.blockReason) {
      throw new Error(`Generation blocked by Gemini (${selectedModel}) content safety filters: ${result.promptFeedback.blockReason}`);
    }

    const candidate = result.candidates?.[0];
    if (!candidate) {
      if (spicyWarning) {
        throw new Error(`${spicyWarning} Gemini fallback returned empty response.`);
      }
      throw new Error("No response candidates returned from AI model. Please verify your prompt or aspect ratio.");
    }

    if (candidate.finishReason === 'SAFETY') {
      throw new Error(`Image generation was blocked by Gemini (${selectedModel}) safety filters. Please adjust prompt or reference image.`);
    }

    const candidateParts = candidate.content?.parts ?? [];
    for (const part of candidateParts) {
      if ((part as any).thought) continue;
      if (part.inlineData?.data) {
        return NextResponse.json({ 
          base64: `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`,
          modelUsed: spicyWarning ? `${selectedModel} (Fallback)` : selectedModel,
          warning: spicyWarning || undefined
        });
      }
    }

    // Check if model returned a text explanation (ignoring interim thought parts)
    const textOutputs = candidateParts
      .filter((p: any) => !p.thought && p.text)
      .map((p: any) => p.text)
      .join(' ')
      .trim();

    if (textOutputs) {
      throw new Error(`AI model returned a text response instead of an image: "${textOutputs.slice(0, 160)}..."`);
    }

    throw new Error("No image data returned from AI model. Please try again with a different prompt or model.");
  } catch (error: any) {
    console.error("Beautify API Error:", error);
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
  }
}
