import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { 
  isSpicyModel,
  isSpicyT2IModel, 
  isSpicyI2IModel,
  resolveSpicyEditModel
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

export async function POST(req: NextRequest) {
  try {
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

      // Check P-Video Turbo Engine
      if (activeVideoModel === 'pvid' || activeVideoModel === 'p-video' || activeVideoModel.includes('p-video')) {
        const pvidRes = await generatePVideo({
          prompt: motionPrompt,
          base64Data,
          mimeType,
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
            console.warn("Could not buffer P-Video URL, returning URL signal:", e);
          }
        }
      }

      // Check SpicyAPI models (h3, seed, wan3 or full path)
      const isSpicyVideo = activeVideoModel === 'h3' || activeVideoModel === 'seed' || activeVideoModel === 'wan3' ||
        activeVideoModel.includes('minimax') || activeVideoModel.includes('seedance') || activeVideoModel.includes('wan');

      if (isSpicyVideo) {
        const spicyRes = await generateSpicyVideo({
          prompt: motionPrompt,
          base64Data,
          mimeType,
          model: activeVideoModel,
          aspectRatio: targetAspect,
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
          error: `SpicyAPI Video (${activeVideoModel}) error: ${spicyRes.error || 'Unknown error'}`
        }, { status });
      }

      // Native Gemini Omni 1.2 Video Generation
      const inputParts: any[] = [];
      if (base64Data) {
        inputParts.push({
          type: "image",
          mime_type: mimeType || "image/jpeg",
          data: base64Data
        });
      }

      if (referenceAnchor?.base64) {
        const refRaw = referenceAnchor.base64;
        const refMime = referenceAnchor.mimeType || (refRaw.match(/data:([^;]+);base64,/)?.[1]) || "image/jpeg";
        const refData = refRaw.includes(",") ? refRaw.split(",")[1] : refRaw;
        inputParts.push({
          type: "image",
          mime_type: refMime,
          data: refData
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

      const interaction = await genAI.interactions.create({
        model: 'gemini-omni-1.2-flash',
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
          message: "Video rendering in progress with Gemini Omni 1.1.",
          modelUsed: 'gemini-omni-1.2-flash'
        });
      }

      throw new Error("Gemini Omni 1.2 completed without producing video data");
    }

    // Image Mode (SpicyAPI & Gemini Nano Banana 2.1 Suite)
    // Normalize legacy model names and aliases
    let normalizedModel = reqSelectedModel || model;
    if (normalizedModel === 'gemini-3.1-flash-image' || normalizedModel === 'gemini-3.1-flash-image-preview') {
      normalizedModel = 'gemini-nano-banana-2.1';
    }
    const activeStillModel = normalizedModel || (imageModelOption === 'lite' ? 'gemini-3.1-flash-lite-image' : 'gemini-nano-banana-2.1');
    let selectedModel = activeStillModel.startsWith('gemini') 
      ? (activeStillModel === 'gemini-3.1-flash-image' ? 'gemini-nano-banana-2.1' : activeStillModel) 
      : (imageModelOption === 'lite' ? 'gemini-3.1-flash-lite-image' : 'gemini-nano-banana-2.1');

    const isEditMode = opMode === 'edit';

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

    const ALLOWED_GEMINI_RATIOS = new Set([
      '1:1', '3:4', '4:3', '9:16', '16:9', '1:4', '1:8', '4:1', '8:1'
    ]);

    const RATIO_MAP: Record<string, string> = {
      '4:5': '3:4',
      '21:9': '16:9',
      '2:1': '16:9',
      '3:2': '4:3',
      '2:3': '3:4'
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

    // 1. Text-to-Image via SpicyAPI (Z-Image Spicy Pro / Qwen 2.1 Turbo / SeedDream 5.5)
    if (opMode === 'create' && (isSpicyT2IModel(activeStillModel) || isExplicitSpicyModel)) {
      const spicyRes = await generateSpicyImage({
        prompt: finalUserPrompt,
        model: activeStillModel,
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

    // Assemble up to maxContextImages (up to 14 for Nano Banana 2.1, 10 for others) Character Context Reference Images
    const maxAllowedCap = selectedModel === 'gemini-nano-banana-2.1' ? 14 : 10;
    const contextCap = Math.max(1, Math.min(Number(maxContextImages) || 10, maxAllowedCap));
    const activeContextImages = Array.isArray(characterContextImages)
      ? characterContextImages.filter((c: any) => c && (c.base64 || c.base64Data) && c.enabled !== false).slice(0, contextCap)
      : [];

    // 2. Image-to-Image / Edit Stills via SpicyAPI (GPT 2.5 Sunburst / Qwen 2.1 Turbo Edit / SeedDream 5.5 Edit)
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

    // 1. Inject /c Subject & Architectural Identity Anchor if provided
    if (referenceAnchor?.base64) {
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

    // 3. Inject target photo if editing an existing photo
    if (isEditMode && base64Data) {
      if (activeContextImages.length > 0) {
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
          data: base64Data,
          mimeType: mimeType || "image/jpeg",
        }
      });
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

    // Configure imageConfig & thinkingConfig according to Nano Banana 2.1 specs
    const config: any = {};
    const targetSize = resolution === '4K' ? '4K' : resolution === '2K' ? '2K' : '1K';

    if (selectedModel === 'gemini-nano-banana-2.1') {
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
      model: selectedModel,
      contents: parts,
      config,
    };

    let result: any;
    try {
      result = await genAI.models.generateContent(generationParams);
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
      if (part.inlineData?.data) {
        return NextResponse.json({ 
          base64: `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`,
          modelUsed: spicyWarning ? `${selectedModel} (Fallback)` : selectedModel,
          warning: spicyWarning || undefined
        });
      }
    }

    // Check if model returned a text explanation
    const textOutputs = candidateParts
      .filter((p: any) => p.text)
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
