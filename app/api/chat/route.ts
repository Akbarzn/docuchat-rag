import { NextRequest, NextResponse } from "next/server";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-20b";

export async function POST(req: NextRequest) {
  let body: { question?: string; context?: string[]; apiKey?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
  }
  const { question, context, apiKey } = body;
  const key = (apiKey || "").trim() || process.env.GROQ_API_KEY || "";
  if (!key) {
    return NextResponse.json(
      {
        error: "MISSING_API_KEY",
        message:
          "No Groq API key found. Add GROQ_API_KEY as an environment variable, or paste a key in the app settings.",
      },
      { status: 400 },
    );
  }
  if (!question?.trim()) {
    return NextResponse.json({ error: "EMPTY_QUESTION" }, { status: 400 });
  }

  const contextBlock = (context ?? [])
    .map((c, i) => `[Source ${i + 1}]\n${c}`)
    .join("\n\n");

  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "You are a document Q&A assistant. Answer using ONLY the provided document excerpts. " +
            "Cite the sources you used as [Source 1], [Source 2]. " +
            "Always answer in the same language as the question — never switch languages. " +
            "If the excerpts do not contain the answer, say so clearly instead of guessing.",
        },
        {
          role: "user",
          content:
            `Document excerpts:\n${contextBlock}\n\n` +
            `Question: ${question}\n\n` +
            "Answer in the same language as the question.",
        },
      ],
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    return NextResponse.json(
      {
        error: "GROQ_ERROR",
        message: err?.error?.message || `Groq API error: ${res.status}`,
      },
      { status: res.status },
    );
  }
  const data = await res.json();
  const answer: string = data?.choices?.[0]?.message?.content ?? "";
  return NextResponse.json({ answer, model: MODEL });
}
