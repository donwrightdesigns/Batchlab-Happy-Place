'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Sparkles, 
  X, 
  Trash2, 
  Plus, 
  Copy, 
  Check, 
  FileText, 
  Layers, 
  Zap, 
  Loader2, 
  Sliders, 
  Type, 
  Image as ImageIcon,
  ArrowRight,
  RefreshCw,
  HelpCircle,
  User as UserIcon,
  CheckCircle2
} from 'lucide-react';
import { ImageModelOption, ImageAspectRatio } from '@/lib/gemini';

import { authorizedFetch } from '@/lib/api-client';

export interface ParsedPromptItem {
  id: string;
  title: string;
  concept?: string;
  visualPrompt: string;
  textOverlay?: string;
  aspectRatio?: ImageAspectRatio;
}

interface BatchPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerateBatch: (items: ParsedPromptItem[], batchTitle: string) => void;
  defaultConcurrency?: number;
  characterContextCount?: number;
  characterContextEnabled?: boolean;
  onOpenCharacterDrawer?: () => void;
  parsePromptsSystemPrompt?: string;
}

const SAMPLE_DOCUMENT = `CONCEPT 1: "BEHIND THE GLASS" (Rain, Silhouettes & Anticipation)
Slide 1: The Approach
Visual Prompt: Editorial photograph shot from outside a dimly lit apartment window at night during light rain, water droplets and streaks blurring the glass. Inside, the soft, warm amber silhouette of a person walking past in a tailored robe, shallow depth of field, cinematic film grain, 35mm lens, moody and mysterious.
Text Overlay: "The best part of the night happens before anyone says a word."
Slide 2: The Touch on Glass
Visual Prompt: Close-up through rain-beaded window glass at night, a single hand pressed gently against the warm interior pane, condensation forming around the fingertips, backlit by a warm tungsten lamp out of focus in the background, high contrast, intimate and atmospheric.
Text Overlay: "You don't need to see everything to feel the heat."
Slide 3: The Shadow Play
Visual Prompt: Low-key interior shot of sheer white curtains billowing slightly near an open window at dusk, casting long, dramatic venetian-blind shadows across a bare wooden floor and the lower hem of an oversized trench coat, warm golden hour light, editorial fashion photography.
Text Overlay: "A little mystery beats an open book every single time."
Slide 4: The Invitation
Visual Prompt: Over-the-shoulder perspective from a shadowy hallway looking toward a partially open bedroom door, warm amber light spilling through the gap, catching the edge of a silk sleeve and a relaxed hand resting on the doorframe, deep shadows, cinematic suspense.
Text Overlay: "Stop swiping on strangers. Start wondering what's behind the door."
CONCEPT 2: "THE MORNING AFTER" (Unmade Linen & Golden Light)
Slide 5: The Golden Sliver
Visual Prompt: Dramatic chiaroscuro photograph of a rumpled heavy linen bedsheet in early morning sunlight, a single bright beam of golden light cutting across the deep folds of fabric while the rest of the room falls into rich shadow, 85mm macro detail, sensual and serene.
Text Overlay: "Imagination fills in the blanks way better than a camera ever could."
Slide 6: The Collarbone & Light
Visual Prompt: Tight editorial crop focusing on a person's neck, collarbone, and shoulder draped loosely in an oversized white button-down shirt, crisp morning window light grazing the skin and fabric texture, face cropped out of frame, soft film grain, natural tones.
Text Overlay: "What you leave covered is always more interesting than what you show."
Slide 7: The Coffee & Steam
Visual Prompt: Moody close-up on a bedside table at dawn, two ceramic espresso cups with delicate wisps of steam rising into a shaft of sunlight, a tangle of soft cashmere blanket and a wristwatch resting beside them, shallow depth of field, intimate lifestyle photography.
Text Overlay: "Chemistry isn't loud. It's the quiet at 7 AM."
Slide 8: The Stretch
Visual Prompt: Wide cinematic shot from the foot of a sunlit bed, capturing only the shadowed silhouette of someone stretching beneath tangled white duvet covers against a bright sheer-curtained window, high-key highlights with deep moody shadows, 35mm analog aesthetic.
Text Overlay: "Find someone worth staying in bed for."
CONCEPT 3: "MIDNIGHT LOUNGE" (Velvet, Shadows & Unspoken Tension)
Slide 9: The Glance Across the Room
Visual Prompt: Cinematic noir-inspired photograph in a dimly lit cocktail lounge, bokeh of warm amber candles in the foreground, sharp focus on the lower half of a person's face smiling subtly over the rim of a crystal coupe glass, wearing a dark velvet blazer, moody rim lighting.
Text Overlay: "Eye contact across a dark room hits harder than any bio."
Slide 10: The Hand on the Table
Visual Prompt: Close-up of a dark polished wood table at night, a single warm spotlight illuminating two hands resting inches apart near a candle, one wearing a sleek silver ring, subtle tension in the fingers, rich shadows, shallow depth of field, 50mm lens.
Text Overlay: "The two inches before you touch are the loudest part of the date."
Slide 11: The Walk Away
Visual Prompt: Moody rear three-quarter view following a person walking down a dimly lit vintage hotel corridor, warm wall sconces casting a crisp kicker light along the edge of a tailored trench coat and dark hair, motion blur, cinematic film still aesthetic.
Text Overlay: "Leave them guessing. Let them follow."
Slide 12: The Key & Door
Visual Prompt: Tight detail shot of a vintage brass hotel key turning in a dark wood door lock, warm hallway light catching the curve of a wrist and the cuff of a silk shirt, deep surrounding shadows, suggestive and mysterious, 35mm Kodak Portra 400 look.
Text Overlay: "Dating for people who appreciate the build-up."
CONCEPT 4: "THE ART OF UNDRESSING" (Silk, Buttons & Negative Space)
Slide 13: The Unbuttoning
Visual Prompt: High-fashion editorial close-up of hands slowly unbuttoning the cuff of a crisp dark dress shirt, dramatic side lighting emphasizing the weave of the fabric and subtle skin texture, dark moody background, sharp focus, 85mm portrait lens.
Text Overlay: "Slow down. Anticipation is the whole point."
Slide 14: The Draped Fabric
Visual Prompt: Artistic still-life portrait focusing on the curve of a back covered by a heavy, draped black silk evening gown, a single narrow strip of warm light tracing the spine and fabric folds while the rest dissolves into deep shadow, minimalist and provocative.
Text Overlay: "Shadows do what filters never can."
Slide 15: The Trench Coat Belt
Visual Prompt: Tight mid-section crop of someone tying the belt of a classic beige gabardine trench coat in a dimly lit entryway, dramatic rim light outlining the silhouette, face out of frame, high-contrast black-and-white editorial photography, rich grain.
Text Overlay: "Nothing is more seductive than restraint."
Slide 16: The Heels on the Floor
Visual Prompt: Low-angle cinematic shot of a dark hardwood floor near a doorway, a pair of elegant heeled shoes kicked off casually beside a fallen silk scarf, warm light spilling from an adjacent room across the floorboards, storytelling through absence.
Text Overlay: "The best stories don't need captions."
CONCEPT 5: "IN FROM THE COLD" (Rain, Firelight & Closeness)
Slide 17: The Shared Umbrella
Visual Prompt: Cinematic street photography at dusk in the rain, shot from behind two people standing close together under a single black umbrella, cool blue twilight rain contrasting with warm golden streetlight reflections on wet cobblestones, shallow depth of field.
Text Overlay: "Sometimes all it takes is one excuse to stand closer."
Slide 18: The Fireplace Glow
Visual Prompt: Cozy low-key interior shot beside a crackling fireplace, warm orange firelight flickering across two pairs of wool-socked feet resting near each other on a textured rug, soft shadows, intimate and inviting atmosphere.
Text Overlay: "Real attraction doesn't need to shout for attention."
Slide 19: The Wine Pour
Visual Prompt: Macro close-up of red wine being poured into a crystal glass in a dark room, backlit by warm candlelight so the liquid glows deep ruby, a shadowy silhouette of two people leaning close together out of focus in the background, cinematic mood.
Text Overlay: "Pour a glass. Turn down the lights. Let your mind wander."
Slide 20: The Whisper
Visual Prompt: Tight silhouette profile of two heads leaning close together in near-darkness, a soft warm rim light outlining the bridge of a nose, lips parted slightly as if whispering, and the curve of a jaw, deep mystery, analog 35mm film aesthetic.
Text Overlay: "Your imagination is the sexiest thing on your phone. Join us`;

export const BatchPromptModal: React.FC<BatchPromptModalProps> = ({
  isOpen,
  onClose,
  onGenerateBatch,
  defaultConcurrency = 3,
  characterContextCount = 0,
  characterContextEnabled = false,
  onOpenCharacterDrawer,
  parsePromptsSystemPrompt
}) => {
  const [rawText, setRawText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [batchTitle, setBatchTitle] = useState('');
  const [brandVoice, setBrandVoice] = useState('');
  const [parsedItems, setParsedItems] = useState<ParsedPromptItem[]>([]);
  const [globalAspectRatio, setGlobalAspectRatio] = useState<ImageAspectRatio>('1:1');
  const [activeTab, setActiveTab] = useState<'input' | 'review'>('input');
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [concurrencyLimit, setConcurrencyLimit] = useState<number>(defaultConcurrency);
  const [imageModelOption, setImageModelOption] = useState<ImageModelOption>('flash');

  if (!isOpen) return null;

  const handleParse = async () => {
    if (!rawText.trim()) {
      setParseError('Please paste document text or a list of prompts.');
      return;
    }

    setIsParsing(true);
    setParseError(null);

    try {
      const res = await authorizedFetch('/api/parse-prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: rawText,
          defaultAspectRatio: globalAspectRatio,
          systemInstruction: parsePromptsSystemPrompt
        })
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || `Error ${res.status}: Failed to extract prompts`);
      }

      const data = await res.json();
      if (!data.items || data.items.length === 0) {
        throw new Error('No valid visual prompts could be extracted from this text. Please check the formatting.');
      }

      setBatchTitle(data.batchTitle || 'Batch Generations');
      setBrandVoice(data.brandVoice || '');
      setParsedItems(data.items);
      setActiveTab('review');
    } catch (err: any) {
      console.error(err);
      setParseError(err.message || 'Failed to parse prompts with Gemini.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleUpdateItem = (index: number, field: keyof ParsedPromptItem, value: any) => {
    setParsedItems(prev => prev.map((item, idx) => idx === index ? { ...item, [field]: value } : item));
  };

  const handleDeleteItem = (index: number) => {
    setParsedItems(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleAddItem = () => {
    const newItem: ParsedPromptItem = {
      id: `prompt-${Date.now()}`,
      title: `Prompt ${parsedItems.length + 1}`,
      visualPrompt: '',
      textOverlay: '',
      aspectRatio: globalAspectRatio
    };
    setParsedItems(prev => [...prev, newItem]);
  };

  const handleApplyGlobalAspectRatio = (ratio: ImageAspectRatio) => {
    setGlobalAspectRatio(ratio);
    setParsedItems(prev => prev.map(item => ({ ...item, aspectRatio: ratio })));
  };

  const handleCopyPrompt = (text: string, index: number) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    }
  };

  const handleStartGeneration = () => {
    const validItems = parsedItems.filter(item => item.visualPrompt.trim().length > 0);
    if (validItems.length === 0) {
      setParseError('Please provide at least one valid visual prompt.');
      return;
    }
    onGenerateBatch(validItems, batchTitle || 'Batch Generation');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-hidden">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="bg-white w-full max-w-5xl h-[92vh] max-h-[850px] rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-border"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-border bg-gray-50/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-black text-white flex items-center justify-center shadow-md">
              <Zap size={20} className="text-yellow-400 fill-yellow-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display font-black text-lg tracking-tight uppercase">Multi-Prompt Batch Ingestion</h3>
                <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-[9px] font-black uppercase tracking-widest rounded-full">
                  Gemini 3.7 Flash
                </span>
              </div>
              <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">
                Paste Word docs, slide scripts, or multi-prompt campaigns to generate in parallel
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* View Switcher */}
            {parsedItems.length > 0 && (
              <div className="flex bg-white p-1 rounded-xl border border-border shadow-xs">
                <button
                  onClick={() => setActiveTab('input')}
                  className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all ${
                    activeTab === 'input' ? 'bg-black text-white' : 'text-gray-400 hover:text-black'
                  }`}
                >
                  Raw Document
                </button>
                <button
                  onClick={() => setActiveTab('review')}
                  className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all ${
                    activeTab === 'review' ? 'bg-black text-white' : 'text-gray-400 hover:text-black'
                  }`}
                >
                  Extracted Prompts ({parsedItems.length})
                </button>
              </div>
            )}

            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-200 rounded-full text-gray-400 hover:text-black transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 bg-[#FAFAFA]">
          {activeTab === 'input' ? (
            <div className="max-w-4xl mx-auto space-y-4">
              {/* Compact Helper Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs">
                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-gray-500 font-medium">
                    Paste your presentation deck script, article, or prompt list:
                  </span>
                  <button
                    onClick={() => setRawText(SAMPLE_DOCUMENT)}
                    className="text-[10px] font-bold text-gray-400 hover:text-black transition-colors underline cursor-pointer"
                  >
                    Load sample
                  </button>
                </div>

                {characterContextEnabled && characterContextCount > 0 ? (
                  <button
                    onClick={onOpenCharacterDrawer}
                    className="flex items-center gap-1.5 px-2.5 py-1 bg-black text-white rounded-lg text-[9px] font-bold uppercase tracking-wider cursor-pointer"
                  >
                    <UserIcon size={12} className="text-accent" />
                    <span>{characterContextCount} Character Anchor{characterContextCount > 1 ? 's' : ''} Linked</span>
                  </button>
                ) : onOpenCharacterDrawer ? (
                  <button
                    onClick={onOpenCharacterDrawer}
                    className="text-[9px] font-bold text-gray-400 hover:text-black uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    + Link Character Anchors
                  </button>
                ) : null}
              </div>

              {/* Text Area */}
              <div className="relative">
                <textarea
                  value={rawText}
                  onChange={(e) => {
                    setRawText(e.target.value);
                    if (parseError) setParseError(null);
                  }}
                  placeholder="Paste your multi-prompt document, slide deck script, or prompt list here..."
                  className="w-full h-80 sm:h-96 p-4 bg-white border border-border rounded-2xl text-xs font-mono leading-relaxed outline-none focus:ring-2 focus:ring-black/10 transition-all resize-none shadow-sm"
                />
                {rawText.length > 0 && (
                  <button
                    onClick={() => setRawText('')}
                    className="absolute top-3 right-3 p-1.5 bg-gray-100 hover:bg-red-50 text-gray-400 hover:text-red-500 rounded-lg text-[9px] font-bold uppercase transition-colors"
                  >
                    Clear Text
                  </button>
                )}
              </div>

              {parseError && (
                <div className="p-3 bg-red-50 text-red-600 border border-red-200 rounded-xl text-xs font-medium">
                  {parseError}
                </div>
              )}

              {/* Configuration & Parse Action */}
              <div className="p-4 bg-white rounded-2xl border border-border shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  {/* Default Aspect Ratio */}
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-gray-400">Default Ratio:</span>
                    <div className="flex bg-gray-100 p-0.5 rounded-lg border border-border">
                      {(['1:1', '16:9', '4:3', '9:16'] as ImageAspectRatio[]).map((ratio) => (
                        <button
                          key={ratio}
                          onClick={() => handleApplyGlobalAspectRatio(ratio)}
                          className={`px-2 py-1 text-[9px] font-bold rounded-md transition-all ${
                            globalAspectRatio === ratio ? 'bg-white text-black shadow-xs font-black' : 'text-gray-500 hover:text-black'
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Model Selector */}
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-gray-400">Model:</span>
                    <div className="flex bg-gray-100 p-0.5 rounded-lg border border-border">
                      <button
                        onClick={() => setImageModelOption('flash')}
                        className={`px-2.5 py-1 text-[9px] rounded-md transition-all ${
                          imageModelOption === 'flash' ? 'bg-black text-white font-black shadow-xs' : 'text-gray-500 hover:text-black font-bold'
                        }`}
                      >
                        Gemini 3.1 Flash HQ
                      </button>
                      <button
                        onClick={() => setImageModelOption('lite')}
                        className={`px-2.5 py-1 text-[9px] rounded-md transition-all ${
                          imageModelOption === 'lite' ? 'bg-black text-white font-black shadow-xs' : 'text-gray-500 hover:text-black font-bold'
                        }`}
                      >
                        Gemini 3.1 Flash Lite
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleParse}
                  disabled={isParsing || !rawText.trim()}
                  className="px-6 py-3 bg-black hover:bg-accent disabled:bg-gray-200 text-white rounded-xl text-xs font-black uppercase tracking-widest transition-all shadow-md flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isParsing ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Extracting Prompts with AI...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} />
                      <span>Extract & Structure Prompts</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Batch Meta Bar */}
              <div className="bg-white p-4 rounded-2xl border border-border shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-black text-white rounded-xl">
                    <Layers size={18} />
                  </div>
                  <div>
                    <input
                      type="text"
                      value={batchTitle}
                      onChange={(e) => setBatchTitle(e.target.value)}
                      placeholder="Batch Title..."
                      className="font-display font-black text-base tracking-tight uppercase bg-transparent outline-none border-b border-transparent focus:border-black"
                    />
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                      {parsedItems.length} Prompts Ready for High-Speed Generation
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {/* Character Context Indicator */}
                  {characterContextCount > 0 && characterContextEnabled ? (
                    <div 
                      onClick={onOpenCharacterDrawer}
                      className="flex items-center gap-1.5 bg-black text-white px-3 py-1.5 rounded-xl cursor-pointer transition-colors shadow-xs"
                      title="Character consistency active"
                    >
                      <UserIcon size={12} className="text-accent" />
                      <span className="text-[9px] font-black uppercase tracking-wider">
                        {characterContextCount} Character Anchor{characterContextCount > 1 ? 's' : ''} Linked
                      </span>
                    </div>
                  ) : onOpenCharacterDrawer ? (
                    <button
                      onClick={onOpenCharacterDrawer}
                      className="flex items-center gap-1.5 bg-gray-50 hover:bg-gray-100 text-gray-500 border border-border px-3 py-1.5 rounded-xl text-[9px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
                    >
                      <UserIcon size={12} />
                      <span>Link Character</span>
                    </button>
                  ) : null}

                  {/* Concurrency Selector */}
                  <div className="flex items-center gap-2 bg-gray-50 px-3 py-1.5 rounded-xl border border-border">
                    <Zap size={14} className="text-yellow-500" />
                    <span className="text-[9px] font-bold uppercase tracking-wider text-gray-500">Parallel Workers:</span>
                    <select
                      value={concurrencyLimit}
                      onChange={(e) => setConcurrencyLimit(Number(e.target.value))}
                      className="bg-transparent font-black text-xs outline-none cursor-pointer"
                    >
                      {[2, 4, 6, 8, 10, 15, 20].map((num) => (
                        <option key={num} value={num}>{num} Parallel</option>
                      ))}
                    </select>
                  </div>

                  <button
                    onClick={handleAddItem}
                    className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-black rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors border border-border"
                  >
                    <Plus size={12} />
                    <span>Add Prompt</span>
                  </button>
                </div>
              </div>

              {brandVoice && (
                <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl flex items-center justify-between text-xs text-blue-900">
                  <div>
                    <span className="font-bold uppercase text-[9px] text-blue-600 block">Brand Voice / Theme</span>
                    <span className="text-[11px] font-medium">{brandVoice}</span>
                  </div>
                </div>
              )}

              {/* Parsed Items Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {parsedItems.map((item, idx) => (
                  <div 
                    key={item.id || idx}
                    className="bg-white rounded-2xl border border-border p-4 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between gap-3 relative group"
                  >
                    <div>
                      {/* Item Header */}
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-black text-white text-[9px] font-black flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) => handleUpdateItem(idx, 'title', e.target.value)}
                            placeholder={`Slide ${idx + 1}`}
                            className="text-xs font-black uppercase tracking-wider bg-transparent outline-none border-b border-transparent focus:border-black max-w-[200px]"
                          />
                        </div>

                        <div className="flex items-center gap-1">
                          <select
                            value={item.aspectRatio || globalAspectRatio}
                            onChange={(e) => handleUpdateItem(idx, 'aspectRatio', e.target.value)}
                            className="text-[9px] font-bold bg-gray-50 border border-border rounded-md px-1.5 py-0.5 outline-none"
                          >
                            <option value="1:1">1:1 Square</option>
                            <option value="16:9">16:9 Landscape</option>
                            <option value="4:3">4:3 Standard</option>
                            <option value="9:16">9:16 Story</option>
                            <option value="2:3">2:3 Portrait</option>
                          </select>

                          <button
                            onClick={() => handleCopyPrompt(item.visualPrompt, idx)}
                            className="p-1 hover:bg-gray-100 rounded text-gray-400 hover:text-black transition-colors"
                            title="Copy Visual Prompt"
                          >
                            {copiedIndex === idx ? <Check size={12} className="text-green-600" /> : <Copy size={12} />}
                          </button>

                          <button
                            onClick={() => handleDeleteItem(idx)}
                            className="p-1 hover:bg-red-50 rounded text-gray-400 hover:text-red-500 transition-colors"
                            title="Delete Item"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>

                      {/* Visual Prompt Input */}
                      <div className="space-y-1">
                        <label className="text-[8px] font-black uppercase tracking-wider text-gray-400">Visual Prompt (AI Image):</label>
                        <textarea
                          value={item.visualPrompt}
                          onChange={(e) => handleUpdateItem(idx, 'visualPrompt', e.target.value)}
                          placeholder="Describe image visual..."
                          className="w-full h-24 p-2 bg-gray-50 border border-border rounded-xl text-[11px] font-sans leading-relaxed outline-none focus:bg-white focus:ring-1 focus:ring-black transition-all resize-none"
                        />
                      </div>

                      {/* Text Overlay Input */}
                      {item.textOverlay !== undefined && (
                        <div className="mt-2 space-y-1">
                          <label className="text-[8px] font-black uppercase tracking-wider text-accent flex items-center gap-1">
                            <Type size={10} />
                            <span>Text Overlay / Caption:</span>
                          </label>
                          <input
                            type="text"
                            value={item.textOverlay}
                            onChange={(e) => handleUpdateItem(idx, 'textOverlay', e.target.value)}
                            placeholder="Optional quote or caption overlay..."
                            className="w-full p-2 bg-amber-50/50 border border-amber-200/60 rounded-xl text-[10px] font-medium outline-none focus:bg-white focus:border-amber-400 transition-all text-amber-950"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border bg-white flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
              {parsedItems.length > 0 ? `${parsedItems.length} Prompts in Queue` : 'Ready to parse text'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2.5 text-[10px] font-black uppercase tracking-widest text-gray-400 hover:text-black transition-colors"
            >
              Cancel
            </button>

            {activeTab === 'review' ? (
              <button
                onClick={handleStartGeneration}
                disabled={parsedItems.length === 0}
                className="px-6 py-2.5 bg-black hover:bg-accent disabled:bg-gray-200 text-white rounded-xl text-xs font-black uppercase tracking-widest transition-all shadow-md flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Zap size={14} className="text-yellow-400 fill-yellow-400" />
                <span>Generate All {parsedItems.length} Images ({concurrencyLimit}x Parallel)</span>
              </button>
            ) : (
              <button
                onClick={handleParse}
                disabled={isParsing || !rawText.trim()}
                className="px-6 py-2.5 bg-black hover:bg-accent disabled:bg-gray-200 text-white rounded-xl text-xs font-black uppercase tracking-widest transition-all shadow-md flex items-center gap-2 disabled:opacity-50"
              >
                {isParsing ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Extracting...</span>
                  </>
                ) : (
                  <>
                    <ArrowRight size={14} />
                    <span>Next: Review {rawText.trim().length > 0 ? 'Prompts' : ''}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
