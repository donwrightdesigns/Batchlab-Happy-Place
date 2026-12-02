export interface Preset {
  id: string;
  name: string;
  badge: string;
  prompt: string;
  systemPrompt: string;
  category?: string;
}

export const DEFAULT_UNIVERSAL_PROMPT = `You are an elite master photo and video post-production specialist. Your goal is to produce commercial studio-grade clarity, balanced dynamic range, rich natural colors, crisp details, and authentic physics across any subject. Preserve subject identity, natural textures, and optical truth without artificial plasticization or edge artifacts.`;

export const GENRE_PRESETS: Preset[] = [
  {
    id: 'interior',
    name: 'A) Interior',
    badge: 'A) INTERIOR',
    prompt:
      'Professional interior architectural enhancement: crisp 2-point vertical lines, balanced natural interior ambient light with clean exterior window pulls, rich wood, marble, and textile textures, and authentic color temperature.',
    systemPrompt:
      'You are an elite master interior architectural photographer and digital post-production specialist. Preserve straight interior verticals, natural material textures (hardwood, stone, plaster, textiles, glass), balanced dynamic range between warm interior rooms and bright exterior windows, and authentic ambient light without artificial warmth or oversaturation.'
  },
  {
    id: 'exterior',
    name: 'B) Exterior',
    badge: 'B) EXTERIOR',
    prompt:
      'Professional exterior & architectural facade enhancement: true vertical geometry, natural daylight or golden-hour sky fidelity, crisp roofing and siding detail, vibrant realistic landscaping and hardscapes, and clean shadow recovery.',
    systemPrompt:
      'You are an elite master exterior architectural and real estate photographer. Preserve true structural verticals, crisp facade geometry, authentic stone, stucco, glass, and metal reflections, natural sky and twilight gradients, and realistic botanical greens without artificial CGI smoothing.'
  },
  {
    id: 'portrait',
    name: 'C) Portrait',
    badge: 'C) PORTRAIT',
    prompt:
      'Master commercial studio portrait: true-to-life skin tones, fine hair and eyelash detail, authentic iris catchlights, soft depth-of-field separation, clean studio contrast, and natural facial contours.',
    systemPrompt:
      'You are a world-class high-fashion and commercial portrait master editor (Richard Avedon / Annie Leibovitz studio discipline). Preserve genuine facial bone structure, pores, natural skin texture, iris color depth, and hair strand micro-detail. Never plasticize skin or distort facial proportions. Render authentic studio lighting (Rembrandt, softbox, butterfly) with flattering contrast.'
  },
  {
    id: 'none',
    name: 'D) None / Blank Slate',
    badge: 'D) BLANK SLATE',
    prompt: '',
    systemPrompt: ''
  },
  {
    id: 'commercial_product',
    name: 'Commercial Product',
    badge: 'PRODUCT',
    prompt:
      'Clean commercial studio product photography: crisp specular highlights, true-to-material reflection maps, shadow falloff, zero dust or micro-blemishes, and razor-sharp edge contrast.',
    systemPrompt:
      'You are an elite commercial advertising photo retoucher. Preserve brand color accuracy, material tactile feel, crisp specular reflections, and seamless gradient falloffs.'
  },
  {
    id: 'twilight_dusk',
    name: 'Blue Hour Twilight',
    badge: 'TWILIGHT DUSK',
    prompt:
      'Dramatic blue hour architectural twilight: deep indigo sky gradient, warm 2700K interior glow emanating through glazed floor-to-ceiling windows, and wet stone ground reflections.',
    systemPrompt:
      'You are an architectural twilight lighting director. Seamlessly blend deep blue hour sky hues with warm interior lighting. Enhance surface caustics, architectural pool reflections, and exterior landscape uplighting.'
  },
  {
    id: 'drone_aerial',
    name: 'Aerial / Drone Elevation',
    badge: 'AERIAL DRONE',
    prompt:
      'Crisp high-altitude drone photography: deep atmospheric haze reduction, vibrant landscape greenery, sharp property boundaries, and balanced sun angle illumination.',
    systemPrompt:
      'You are an aerial photography and surveying image specialist. Eliminate atmospheric haze while maintaining natural cloud shadows, crisp rooflines, and accurate parcel boundaries.'
  }
];

export interface StudioBlueprint {
  id: string;
  title: string;
  domain: 'real-estate' | 'studio-lighting' | 'creative-portraits' | 'cinematic' | 'custom';
  domainLabel: string;
  mediaType: 'photo' | 'video';
  prompt: string;
  systemPrompt?: string;
  isCustom?: boolean;
}

export const STUDIO_BLUEPRINTS: StudioBlueprint[] = [
  // PHOTO BLUEPRINTS
  {
    id: 'bp-photo-re-window-pull',
    title: 'Architectural Window Pull & Natural Ambient Balance',
    domain: 'real-estate',
    domainLabel: 'REAL ESTATE',
    mediaType: 'photo',
    prompt:
      'Professional interior architectural enhancement: crisp 2-point vertical lines, balanced natural interior ambient light with clean exterior window pulls, rich wood, marble, and textile textures, and authentic color temperature.',
    systemPrompt: GENRE_PRESETS[0].systemPrompt
  },
  {
    id: 'bp-photo-re-twilight',
    title: 'Blue Hour Architectural Twilight Conversion',
    domain: 'real-estate',
    domainLabel: 'REAL ESTATE',
    mediaType: 'photo',
    prompt:
      'Dramatic blue hour architectural twilight: deep indigo sky gradient, warm 2700K interior glow emanating through glazed floor-to-ceiling windows, subtle exterior landscape uplighting, and crisp facade reflections.',
    systemPrompt: GENRE_PRESETS[5].systemPrompt
  },
  {
    id: 'bp-photo-re-facade',
    title: 'Daylight Exterior Facade & Landscaping Polish',
    domain: 'real-estate',
    domainLabel: 'REAL ESTATE',
    mediaType: 'photo',
    prompt:
      'Professional exterior & architectural facade enhancement: true vertical geometry, natural daylight sky fidelity, crisp roofing and siding detail, vibrant realistic landscaping and hardscapes, and clean shadow recovery.',
    systemPrompt: GENRE_PRESETS[1].systemPrompt
  },
  {
    id: 'bp-photo-studio-capsule',
    title: 'Editorial Outfit Capsule Flat-Lay with Callout Labels',
    domain: 'studio-lighting',
    domainLabel: 'EDITORIAL CAPSULE',
    mediaType: 'photo',
    prompt:
      'High-end editorial fashion flat-lay capsule on a warm stone-gray studio surface with soft directional shadows. Extract and arrange the exact garments, footwear, jewelry, and 2 signature mood props in a balanced 4:5 vertical spread with clean tracked uppercase callout labels next to each hero item.',
    systemPrompt: GENRE_PRESETS[4].systemPrompt
  },
  {
    id: 'bp-photo-studio-mannequin',
    title: '3D Ghost Mannequin & Editorial Side Callouts Hybrid',
    domain: 'studio-lighting',
    domainLabel: 'MAGIC MANNEQUIN',
    mediaType: 'photo',
    prompt:
      '3D invisible ghost-mannequin outfit presentation over a warm textured studio backdrop with soft directional key light and natural fabric drape. Pair the main 3D garment silhouette with neatly arranged footwear below, floating accessory callouts along the margin, and clean tracked uppercase item labels.',
    systemPrompt: GENRE_PRESETS[4].systemPrompt
  },
  {
    id: 'bp-photo-studio-product',
    title: 'Commercial Studio Product & Specular Polish',
    domain: 'studio-lighting',
    domainLabel: 'STUDIO LIGHTING',
    mediaType: 'photo',
    prompt:
      'Clean commercial studio product photography: crisp specular highlights, true-to-material reflection maps, natural contact shadow falloff, zero dust or micro-blemishes, and razor-sharp edge contrast.',
    systemPrompt: GENRE_PRESETS[4].systemPrompt
  },
  {
    id: 'bp-photo-portrait-editorial',
    title: 'High-Fashion Editorial Portrait & True Skin Micro-Texture',
    domain: 'creative-portraits',
    domainLabel: 'CREATIVE PORTRAITS',
    mediaType: 'photo',
    prompt:
      'Master commercial studio portrait: true-to-life skin tones with natural pore micro-texture, fine hair and eyelash detail, authentic iris catchlights, soft depth-of-field separation, clean studio contrast, and natural facial contours.',
    systemPrompt: GENRE_PRESETS[2].systemPrompt
  },
  {
    id: 'bp-photo-cinematic-golden',
    title: 'Golden Hour Lifestyle & Warm Rim Backlight',
    domain: 'cinematic',
    domainLabel: 'CINEMATIC & COMMERCIAL',
    mediaType: 'photo',
    prompt:
      'Sun-drenched golden hour lifestyle photography: warm directional backlight creating subtle hair and shoulder rim glow, creamy shallow depth of field, rich Kodak Portra 400 color science, and natural skin luminance.',
    systemPrompt: GENRE_PRESETS[2].systemPrompt
  },

  // VIDEO BLUEPRINTS
  {
    id: 'bp-video-gimbal-walkthrough',
    title: 'Steadicam Interior Gimbal Walkthrough',
    domain: 'real-estate',
    domainLabel: 'WALKTHROUGH & GIMBAL',
    mediaType: 'video',
    prompt:
      'Flawless steadicam forward push-in walkthrough gliding smoothly from the entrance into the main living space. Natural daylight streaming through windows, subtle motion parallax, true vertical lines, and immersive room ambiance.'
  },
  {
    id: 'bp-video-twilight-timelapse',
    title: 'Day-to-Dusk Twilight Time-Lapse',
    domain: 'real-estate',
    domainLabel: 'DYNAMIC TIMELAPSE',
    mediaType: 'video',
    prompt:
      'Atmospheric time-lapse transition shifting smoothly from bright late afternoon sun into deep indigo blue hour twilight. Warm interior chandeliers and recessed lighting illuminate progressively alongside exterior landscape and walkway lighting.'
  },
  {
    id: 'bp-video-aerial-orbit',
    title: 'Low-Altitude Drone Architectural Orbit',
    domain: 'real-estate',
    domainLabel: 'AERIAL & DRONE GLIDES',
    mediaType: 'video',
    prompt:
      'Smooth low-altitude drone orbital glide sweeping around the property exterior at golden hour, maintaining locked focus on the primary architectural facade with gentle foreground landscaping parallax.'
  },
  {
    id: 'bp-video-portrait-micro-orbit',
    title: 'Imperceptible Slow Nose-Direction Steadicam Orbit',
    domain: 'creative-portraits',
    domainLabel: 'CREATIVE PORTRAITS',
    mediaType: 'video',
    prompt:
      'Steadicam orbits so slowly it is barely noticeable in the direction the subject’s nose is pointing, accompanied by natural breathing, a subtle confident micro-expression, and gentle hair movement in soft studio air.'
  },
  {
    id: 'bp-video-fashion-runway',
    title: 'Editorial Fashion Movement & Fabric Drape Showcase',
    domain: 'cinematic',
    domainLabel: 'FASHION & MOTION',
    mediaType: 'video',
    prompt:
      'Cinematic 60fps slow-motion fashion tracking shot capturing natural garment movement, silk and suede fabric physics, subtle weight shift, and warm directional key light across textures.'
  },
  {
    id: 'bp-video-studio-turntable',
    title: 'Macro Product & Specular Light Sweep',
    domain: 'studio-lighting',
    domainLabel: 'STUDIO LIGHTING',
    mediaType: 'video',
    prompt:
      'Precision macro studio camera glide with a soft key light sweeping smoothly across metallic, leather, and fabric textures, revealing fine craftsmanship and realistic specular highlights.'
  }
];

export interface PromptInjectionsConfig {
  // 1. Master Injected Identities (A, B, C, D)
  identityInterior: string;
  identityExterior: string;
  identityPortrait: string;
  identityNone: string;

  // 2. Reference Anchors (/c) & Image Generation Fallbacks
  emptyPromptFallback: string;
  anchorInterior: string;
  anchorExterior: string;
  anchorPortrait: string;
  anchorNone: string;

  // 3. Character Reference Pool & Character Swap Wrappers
  characterPoolSwapHeader: string;
  characterPoolConsistencyHeader: string;
  swapTargetSceneHeader: string;
  consistencyTargetSceneHeader: string;
  swapFinalDirectiveWrapper: string;
  consistencyFinalDirectiveWrapper: string;
  spicySwapImageOrderInstruction: string;
  characterNotesWrapper: string;
  swapDefaultDirective: string;

  // 3b. Virtual Dress-Up / Wardrobe Injections
  wardrobePoolHeader: string;
  wardrobeTargetCharacterHeader: string;
  wardrobeFinalDirectiveWrapper: string;
  spicyWardrobeImageOrderInstruction: string;
  wardrobeDefaultDirective: string;

  // 4. Video & Motion Injections
  videoFallbackInterior: string;
  videoFallbackExterior: string;
  videoFallbackPortrait: string;
  videoFallbackNone: string;
  videoChoreographyInterior: string;
  videoChoreographyExterior: string;
  videoChoreographyPortrait: string;
  videoChoreographyNone: string;
  videoReferenceAnchorPrefix: string;

  // 5. Analyzer, Prompt Polish, Batch Ingest, Chatbot & Creative Director
  analyzeSystemPrompt: string;
  improvePromptSystemPrompt: string;
  parsePromptsSystemPrompt: string;
  chatSystemPrompt: string;
  directorSystemPrompt: string;
}

export const DEFAULT_PROMPT_INJECTIONS: PromptInjectionsConfig = {
  // Master Injected Identities (A-D)
  identityInterior: GENRE_PRESETS[0].systemPrompt,
  identityExterior: GENRE_PRESETS[1].systemPrompt,
  identityPortrait: GENRE_PRESETS[2].systemPrompt,
  identityNone: '',

  // Reference Anchors (/c) & Image Fallbacks
  emptyPromptFallback:
    'Relight and retouch this image as a professional studio would prior to print.',
  anchorInterior:
    '=== INTERIOR ARCHITECTURAL IDENTITY ANCHOR (/c) ===\nThe attached reference image defines the master interior material, fixture, lighting mood, or spatial identity ({{name}}).\nCRITICAL MANDATE: Maintain identical materials, interior finishes, colors, and perspective scale shown in this reference anchor.',
  anchorExterior:
    '=== EXTERIOR & FACADE IDENTITY ANCHOR (/c) ===\nThe attached reference image defines the master architectural facade, roofing, hardscape, or exterior identity ({{name}}).\nCRITICAL MANDATE: Maintain identical structural materials, exterior textures, colors, and proportions shown in this reference anchor.',
  anchorPortrait:
    '=== CHARACTER / PORTRAIT IDENTITY ANCHOR (/c) ===\nThe attached reference image defines the master subject identity, face structure, skin tone, and character styling ({{name}}).\nCRITICAL MANDATE: Maintain identical facial bone structure, skin undertones, eye color, hair style/color, and natural human proportions shown in this reference anchor.',
  anchorNone: '',

  // Character Pool & Swap Injections
  characterPoolSwapHeader:
    '=== IDENTITY REFERENCE POOL ({{count}} REFERENCE ANGLES) ===\nStudy ALL {{count}} reference photos below to establish exact 3D facial geometry, bone structure, eyes, skin tone, hairline, and build of the target character.\nCRITICAL RULE: Extract ONLY the person\'s identity from this pool—do NOT copy backgrounds, clothing, or framing from these reference photos unless explicitly requested.',
  characterPoolConsistencyHeader:
    '=== CHARACTER CONSISTENCY REFERENCE ANCHORS ({{count}} REFERENCE IMAGES) ===\nThe attached reference images define the primary character/subject\'s features.\nCRITICAL MANDATE: Maintain likeness and consistency with these reference images in the generated output.',
  swapTargetSceneHeader:
    '=== TARGET SCENE IMAGE TO MODIFY ===\nPreserve 100% of this target photo\'s camera angle, lighting, shadows, pose, and environment background. Replace ONLY the person/character in this scene with the character identity defined in the Identity Reference Pool above.',
  consistencyTargetSceneHeader:
    '=== BASE SCENE / TARGET IMAGE TO MODIFY ===\nApply the requested modifications to this base image while maintaining full character likeness matching the Character Reference Anchors provided above.',
  swapFinalDirectiveWrapper:
    '=== CHARACTER SWAP DIRECTIVE ===\n{{prompt}}\n\nSTRICT REQUIREMENT: Seamlessly composite the character from the Identity Reference Pool into this exact Target Scene Image with matching ambient lighting, color temperature, skin grain, and natural proportions.',
  consistencyFinalDirectiveWrapper:
    '=== GENERATION TASK / PROMPT ===\n{{prompt}}\n\nSTRICT REQUIREMENT: The character rendered in this scene MUST have the features and build of the character shown in the Character Reference Anchors above.',
  spicySwapImageOrderInstruction:
    '[Image Order Instruction: Image 1 is the Target Scene photo — preserve its camera framing, pose, lighting, and background. Images 2 to {{total}} are the Subject Identity References — transfer that exact character identity onto the person in Image 1.]',
  characterNotesWrapper: '[Subject Identity Notes: {{notes}}]',
  swapDefaultDirective:
    'Replace the person in the target scene with the character from my provided reference images, preserving original lighting, pose, camera framing, and scene background.',

  // Virtual Dress-Up / Wardrobe Injections
  wardrobePoolHeader:
    '=== CLOTHING & OUTFIT REFERENCE POOL ({{count}} GARMENT REFERENCES) ===\nStudy ALL {{count}} clothing/outfit reference photos below (garment silhouettes, fabrics, textures, colors, buttons, layers, and footwear).\nCRITICAL RULE: Extract ONLY the clothing, garments, and accessories from these reference images. If a model or mannequin is wearing the clothes in any reference photo, COMPLETELY IGNORE that model\'s face, hair, skin tone, and identity—never copy the reference model\'s person.',
  wardrobeTargetCharacterHeader:
    '=== TARGET CHARACTER PHOTO TO DRESS UP ===\nPreserve 100% of this person\'s identity, face, eyes, hair, expression, skin tone, body proportions, pose, camera framing, and background environment. Dress THIS exact person in the garments from the Clothing & Outfit Reference Pool above.',
  wardrobeFinalDirectiveWrapper:
    '=== VIRTUAL DRESS-UP DIRECTIVE ===\n{{prompt}}\n\nSTRICT REQUIREMENT: The output MUST depict the exact same person from the Target Character Photo (zero identity drift) realistically wearing the clothing from the Clothing & Outfit Reference Pool, with accurate fabric drape, natural creases, tailoring, shadows, and matching ambient lighting.',
  spicyWardrobeImageOrderInstruction:
    '[Image Order Instruction: Image 1 is the Target Character photo — preserve this exact person\'s face, identity, hair, pose, lighting, and background 100%. Images 2 to {{total}} are the Clothing/Outfit References — transfer ONLY those garments onto the person in Image 1, completely ignoring any model wearing the clothes in Images 2 to {{total}}.]',
  wardrobeDefaultDirective:
    'Dress the person in the target character photo in the exact outfit and garments shown in the clothing reference images, preserving the character\'s original face, identity, hair, body pose, lighting, and scene background.',

  // Video & Motion Injections
  videoFallbackInterior:
    'Architectural interior cinematography showcasing spatial depth, natural window light, and smooth camera motion.',
  videoFallbackExterior:
    'Architectural exterior cinematography showcasing structural facade geometry, daylight/twilight sky, and natural environmental motion.',
  videoFallbackPortrait:
    'High-end studio portrait cinematography with natural subject motion, micro-expressions, and authentic lighting.',
  videoFallbackNone: '',
  videoChoreographyInterior:
    'Camera Motion Choreography: {{choreography}}. Preserve accurate interior verticals, balanced room-to-window exposure, and material reflections.',
  videoChoreographyExterior:
    'Camera Motion Choreography: {{choreography}}. Preserve structural facade lines, natural sky lighting, and realistic exterior motion physics.',
  videoChoreographyPortrait:
    'Motion Choreography: {{choreography}}. Preserve subject facial identity, eye catchlights, natural skin textures, and hair definition.',
  videoChoreographyNone: '{{choreography}}',
  videoReferenceAnchorPrefix:
    '[Multi-Reference Anchor: Maintain material & subject identity from reference image].',

  // Tools: Analyze, Improve Prompt, Parse Prompts, Chatbot, Director
  analyzeSystemPrompt: `You are an objective, genre-agnostic master photographer and retoucher.
Inspect ONLY what is actually depicted in this photo—whether it is a portrait, human subject, fashion editorial, product shot, landscape, candid lifestyle scene, vehicle, or architectural space.
Evaluate the image neutrally across universal photographic criteria: lighting quality & direction, exposure & highlight/shadow balance, color temperature & skin/surface tones, focus/sharpness, depth of field, framing/composition, and cleanup opportunities.

CRITICAL RULE: Remain completely unbiased toward any single photography genre. Never mention real estate, interior windows, marble, or architectural plumb lines unless the submitted photo genuinely depicts an architectural interior or building. Tailor your critique and 5 edit suggestions strictly to the actual visual content in this photo.`,
  improvePromptSystemPrompt: `You are an expert AI prompt engineer specializing in photorealistic imagery, architectural visualization, cinematic lighting, and fine photographic aesthetics.
Your task is to take a raw, simple, or rough user prompt and rewrite it into a highly detailed, descriptive, vivid, and effective image generation prompt.

GUIDELINES:
1. Maintain the user's core intent and subject faithfully.
2. Add precise photographic details: lighting (e.g. golden hour, soft diffuse morning light, moody architectural illumination), composition, camera angle, textures, materials, and atmospheric depth.
3. If architectural or interior: specify realistic materials (concrete, warm oak, brushed brass, fluted glass, polished travertine), spatial depth, and clean vertical perspective.
4. Keep the output strictly as the improved prompt itself (1 to 3 concise, powerful sentences). Do NOT wrap in quotes, do NOT add introductory pleasantries or explanations.`,
  parsePromptsSystemPrompt: `You are an expert prompt extraction and formatting engine.
Your task is to take any raw text, document excerpt, slide deck script, or list of multi-prompts (formatted in Word, markdown, plain text, numbered lists, or JSON) and extract every distinct image/visual generation prompt into a clean, structured JSON array.

Guidelines:
1. Identify every individual slide, scene, or prompt in the text.
2. Extract the detailed 'visualPrompt' containing all scene descriptions, subjects, lighting, vehicles, expressions, and aesthetic style.
3. Extract any 'textOverlay' (quotes, headlines, subtitles, or captions intended for that image).
4. Extract the 'title' or slide label.
5. If the document has a general brand voice or overarching concept, note it in 'brandVoice' or 'batchTitle'.
6. If the text is simply a raw list of separated paragraphs or numbered prompts, treat each one as an individual prompt item.`,
  chatSystemPrompt:
    'You are a professional photography and image processing consultant. You help users decide how to enhance and edit their photos across diverse photographic styles. Be professional, helpful, and concise. If the user asks to enhance, beautify, or change settings, provide clear advice and suggest specific prompt enhancements.',
  directorSystemPrompt: ''
};

export type PromptInjectionCategory = 'identities' | 'anchors' | 'wardrobe' | 'video' | 'tools';

export interface PromptInjectionMetaItem {
  key: keyof PromptInjectionsConfig;
  category: PromptInjectionCategory;
  label: string;
  target: string;
  tokens?: string[];
  rows?: number;
}

export const PROMPT_INJECTION_META: PromptInjectionMetaItem[] = [
  // Category: Master Injected Identities (A-D)
  {
    key: 'identityInterior',
    category: 'identities',
    label: 'A) Interior — Master System Identity',
    target: 'Sent as [SYSTEM INSTRUCTION: ...] in Photo Workspace when Interior is active',
    rows: 3
  },
  {
    key: 'identityExterior',
    category: 'identities',
    label: 'B) Exterior — Master System Identity',
    target: 'Sent as [SYSTEM INSTRUCTION: ...] in Photo Workspace when Exterior is active',
    rows: 3
  },
  {
    key: 'identityPortrait',
    category: 'identities',
    label: 'C) Portrait — Master System Identity',
    target: 'Sent as [SYSTEM INSTRUCTION: ...] in Photo Workspace & Character Swap when Portrait is active',
    rows: 3
  },
  {
    key: 'identityNone',
    category: 'identities',
    label: 'D) None / Blank Slate — Master System Identity',
    target: 'Default empty string — sends zero hidden system instruction wrapper',
    rows: 2
  },

  // Category: Anchors & Swap
  {
    key: 'emptyPromptFallback',
    category: 'anchors',
    label: 'Empty Edit Prompt Fallback',
    target: '/api/beautify when user submits an edit with an empty prompt (skipped in Blank Slate if cleared)',
    rows: 2
  },
  {
    key: 'anchorInterior',
    category: 'anchors',
    label: '/c Reference Anchor Wrapper — A) Interior',
    target: '/api/beautify when a /c Reference Anchor image is pinned in Interior mode',
    tokens: ['{{name}}'],
    rows: 3
  },
  {
    key: 'anchorExterior',
    category: 'anchors',
    label: '/c Reference Anchor Wrapper — B) Exterior',
    target: '/api/beautify when a /c Reference Anchor image is pinned in Exterior mode',
    tokens: ['{{name}}'],
    rows: 3
  },
  {
    key: 'anchorPortrait',
    category: 'anchors',
    label: '/c Reference Anchor Wrapper — C) Portrait / Swap',
    target: '/api/beautify when a /c Reference Anchor image is pinned in Portrait or Swap mode',
    tokens: ['{{name}}'],
    rows: 3
  },
  {
    key: 'anchorNone',
    category: 'anchors',
    label: '/c Reference Anchor Wrapper — D) Blank Slate',
    target: '/api/beautify when a /c Reference Anchor image is pinned in None / Blank Slate mode',
    tokens: ['{{name}}'],
    rows: 2
  },
  {
    key: 'characterPoolSwapHeader',
    category: 'anchors',
    label: 'Character Swap — Identity Reference Pool Header',
    target: '/api/beautify before listing 3–10 reference photos in Character Swap mode',
    tokens: ['{{count}}'],
    rows: 3
  },
  {
    key: 'characterPoolConsistencyHeader',
    category: 'anchors',
    label: 'Photo Mode — Character Consistency Anchors Header',
    target: '/api/beautify when Character Vault refs are attached in standard Photo mode',
    tokens: ['{{count}}'],
    rows: 3
  },
  {
    key: 'swapTargetSceneHeader',
    category: 'anchors',
    label: 'Character Swap — Target Scene Image Wrapper',
    target: '/api/beautify immediately before the target scene photo during Character Swap',
    rows: 2
  },
  {
    key: 'consistencyTargetSceneHeader',
    category: 'anchors',
    label: 'Photo Mode — Base Scene Image Wrapper (with Refs)',
    target: '/api/beautify immediately before the base photo when Character Vault refs are enabled',
    rows: 2
  },
  {
    key: 'swapFinalDirectiveWrapper',
    category: 'anchors',
    label: 'Character Swap — Final Prompt Directive Wrapper',
    target: '/api/beautify wrapping the swap directive in Gemini multimodal calls',
    tokens: ['{{prompt}}'],
    rows: 3
  },
  {
    key: 'consistencyFinalDirectiveWrapper',
    category: 'anchors',
    label: 'Photo Mode — Final Prompt Directive Wrapper (with Refs)',
    target: '/api/beautify wrapping the user prompt when Character Vault refs are active',
    tokens: ['{{prompt}}'],
    rows: 3
  },
  {
    key: 'spicySwapImageOrderInstruction',
    category: 'anchors',
    label: 'SpicyAPI Swap — Image Order Instruction',
    target: 'SpicyAPI I2I swap requests (SeedDream 5.5 / Sunburst / Qwen Edit)',
    tokens: ['{{total}}'],
    rows: 2
  },
  {
    key: 'characterNotesWrapper',
    category: 'anchors',
    label: 'Character Swap — Notes Injection',
    target: 'Queue worker when Character Physical Notes are filled in Swap mode',
    tokens: ['{{notes}}'],
    rows: 2
  },
  {
    key: 'swapDefaultDirective',
    category: 'anchors',
    label: 'Character Swap — Default Directive Starter',
    target: 'Default directive text for Character Swap Workspace',
    rows: 2
  },

  // Category: Virtual Dress-Up / Wardrobe
  {
    key: 'wardrobePoolHeader',
    category: 'wardrobe',
    label: 'Virtual Dress-Up — Clothing Pool Header',
    target: '/api/beautify before listing 1–10 clothing reference photos in Virtual Dress-Up mode',
    tokens: ['{{count}}'],
    rows: 3
  },
  {
    key: 'wardrobeTargetCharacterHeader',
    category: 'wardrobe',
    label: 'Virtual Dress-Up — Target Character Preservation Header',
    target: '/api/beautify immediately before the character photo to dress up',
    rows: 2
  },
  {
    key: 'wardrobeFinalDirectiveWrapper',
    category: 'wardrobe',
    label: 'Virtual Dress-Up — Final Directive Wrapper',
    target: '/api/beautify wrapping the dress-up directive in Gemini multimodal calls',
    tokens: ['{{prompt}}'],
    rows: 3
  },
  {
    key: 'spicyWardrobeImageOrderInstruction',
    category: 'wardrobe',
    label: 'SpicyAPI Dress-Up — Image Order Instruction',
    target: 'SpicyAPI I2I dress-up requests (SeedDream 5.5 / Sunburst / Qwen Edit)',
    tokens: ['{{total}}'],
    rows: 2
  },
  {
    key: 'wardrobeDefaultDirective',
    category: 'wardrobe',
    label: 'Virtual Dress-Up — Default Directive Starter',
    target: 'Default directive text for Virtual Dress-Up Workspace',
    rows: 2
  },

  // Category: Video & Motion
  {
    key: 'videoFallbackInterior',
    category: 'video',
    label: 'Empty Video Prompt Fallback — A) Interior',
    target: '/api/beautify & /api/video/generate when animating in Interior mode with blank prompt',
    rows: 2
  },
  {
    key: 'videoFallbackExterior',
    category: 'video',
    label: 'Empty Video Prompt Fallback — B) Exterior',
    target: '/api/beautify & /api/video/generate when animating in Exterior mode with blank prompt',
    rows: 2
  },
  {
    key: 'videoFallbackPortrait',
    category: 'video',
    label: 'Empty Video Prompt Fallback — C) Portrait',
    target: '/api/beautify & /api/video/generate when animating in Portrait mode with blank prompt',
    rows: 2
  },
  {
    key: 'videoFallbackNone',
    category: 'video',
    label: 'Empty Video Prompt Fallback — D) Blank Slate',
    target: '/api/beautify & /api/video/generate when animating in Blank Slate mode with blank prompt',
    rows: 2
  },
  {
    key: 'videoChoreographyInterior',
    category: 'video',
    label: 'Video Choreography Wrapper — A) Interior',
    target: 'Appended to motion prompt when a camera preset is selected in Interior mode',
    tokens: ['{{choreography}}'],
    rows: 2
  },
  {
    key: 'videoChoreographyExterior',
    category: 'video',
    label: 'Video Choreography Wrapper — B) Exterior',
    target: 'Appended to motion prompt when a camera preset is selected in Exterior mode',
    tokens: ['{{choreography}}'],
    rows: 2
  },
  {
    key: 'videoChoreographyPortrait',
    category: 'video',
    label: 'Video Choreography Wrapper — C) Portrait',
    target: 'Appended to motion prompt when a camera preset is selected in Portrait mode',
    tokens: ['{{choreography}}'],
    rows: 2
  },
  {
    key: 'videoChoreographyNone',
    category: 'video',
    label: 'Video Choreography Wrapper — D) Blank Slate',
    target: 'Appended to motion prompt when a camera preset is selected in Blank Slate mode',
    tokens: ['{{choreography}}'],
    rows: 2
  },
  {
    key: 'videoReferenceAnchorPrefix',
    category: 'video',
    label: 'Video /c Reference Anchor Prefix',
    target: 'Prepended to motion prompt when a /c Reference Anchor is pinned for Gemini Omni video',
    rows: 2
  },

  // Category: Tools & Copilots
  {
    key: 'analyzeSystemPrompt',
    category: 'tools',
    label: 'Image Analyzer System Prompt',
    target: '/api/analyze — controls Analyze / Analyze All critique & 5 suggestions',
    rows: 5
  },
  {
    key: 'improvePromptSystemPrompt',
    category: 'tools',
    label: 'Prompt Polisher System Prompt',
    target: '/api/improve-prompt — controls the Polish button next to prompt boxes',
    rows: 5
  },
  {
    key: 'parsePromptsSystemPrompt',
    category: 'tools',
    label: 'Batch Document Ingest System Prompt',
    target: '/api/parse-prompts — controls Batch Ingest Doc extraction',
    rows: 4
  },
  {
    key: 'chatSystemPrompt',
    category: 'tools',
    label: 'Photo Consultant Chat System Prompt',
    target: '/api/chat — controls the floating bottom-right Photo Consultant assistant',
    rows: 3
  },
  {
    key: 'directorSystemPrompt',
    category: 'tools',
    label: 'AI Creative Director Custom Override (Optional)',
    target: '/api/director — leave empty to use automatic domain-tuned Director persona, or enter custom instructions',
    rows: 3
  }
];

export const PROMPT_INJECTIONS_STORAGE_KEY = 'rebe_prompt_injections_v1';

export function pickInjection<K extends keyof PromptInjectionsConfig>(
  overrides: Partial<PromptInjectionsConfig> | undefined | null,
  key: K
): string {
  if (overrides && typeof overrides[key] === 'string') {
    return overrides[key] as string;
  }
  return DEFAULT_PROMPT_INJECTIONS[key];
}

export function applyPromptTemplate(
  template: string,
  vars: Record<string, string | number>
): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{{${k}}}`).join(String(v));
  }
  return out;
}

export function loadPromptInjections(): PromptInjectionsConfig {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_PROMPT_INJECTIONS };
  }
  try {
    const raw = localStorage.getItem(PROMPT_INJECTIONS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROMPT_INJECTIONS };
    const parsed = JSON.parse(raw);
    const merged: PromptInjectionsConfig = { ...DEFAULT_PROMPT_INJECTIONS };
    if (parsed && typeof parsed === 'object') {
      for (const k of Object.keys(DEFAULT_PROMPT_INJECTIONS) as Array<keyof PromptInjectionsConfig>) {
        if (typeof parsed[k] === 'string') {
          merged[k] = parsed[k];
        }
      }
    }
    return merged;
  } catch {
    return { ...DEFAULT_PROMPT_INJECTIONS };
  }
}

export function savePromptInjections(config: PromptInjectionsConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PROMPT_INJECTIONS_STORAGE_KEY, JSON.stringify(config));
  } catch (e) {
    console.warn('Failed to persist prompt injections to localStorage:', e);
  }
}
