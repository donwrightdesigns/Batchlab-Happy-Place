import { GoogleGenAI } from "@google/genai";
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
    const { messages, uploadedImages, systemPrompt } = await req.json();

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: "GEMINI_API_KEY not configured on server" }, { status: 500 });
    }

    const imageContext = uploadedImages && uploadedImages.length > 0
      ? `Uploaded images: ${uploadedImages.map((img: any) => img.name).join(', ')}.`
      : 'No images uploaded yet.';

    const baseInstruction =
      typeof systemPrompt === 'string'
        ? systemPrompt.trim()
        : DEFAULT_PROMPT_INJECTIONS.chatSystemPrompt;

    const systemInstruction = baseInstruction
      ? `${baseInstruction}\n\n${imageContext}`
      : imageContext;

    const chat = genAI.chats.create({
      model: "gemini-4-hydrogen",
      config: { systemInstruction }
    });

    const lastMessage = messages[messages.length - 1]?.content || "Hello";
    const response = await chat.sendMessage({ message: lastMessage });

    return NextResponse.json({ text: response.text });
  } catch (error: any) {
    console.error("Chat API Error:", error);
    return NextResponse.json({ error: error.message || "Chat failed" }, { status: 500 });
  }
}
