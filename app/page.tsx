"use client";

import { useEffect, useRef, useState } from "react";
import { splitIntoChunks, scoreChunks, type Chunk } from "@/lib/retrieval";
import { SAMPLE_DOC, SAMPLE_DOC_TITLE, SAMPLE_QUESTIONS } from "@/lib/sample-doc";

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: Chunk[];
}

const KEY_STORAGE = "docuchat-groq-key";

async function extractPdfText(file: File): Promise<string> {
  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";
  const data = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const parts: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    parts.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
  }
  return parts.join("\n\n");
}

export default function Home() {
  const [docTitle, setDocTitle] = useState("");
  const [docText, setDocText] = useState("");
  const [chunks, setChunks] = useState<Chunk[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      setApiKey(localStorage.getItem(KEY_STORAGE) ?? "");
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  function loadDocument(title: string, text: string) {
    setDocTitle(title);
    setDocText(text);
    setChunks(splitIntoChunks(text));
    setMessages([]);
    setError("");
  }

  function loadSample() {
    loadDocument(SAMPLE_DOC_TITLE, SAMPLE_DOC);
  }

  async function handleFile(file: File) {
    setError("");
    try {
      let text = "";
      if (file.name.toLowerCase().endsWith(".pdf")) {
        text = await extractPdfText(file);
      } else {
        text = await file.text();
      }
      if (!text.trim()) {
        setError("Could not read any text from this file.");
        return;
      }
      loadDocument(file.name, text);
    } catch (e) {
      setError(`Failed to read file: ${e instanceof Error ? e.message : "unknown error"}`);
    }
  }

  function saveKey(key: string) {
    setApiKey(key);
    try {
      if (key.trim()) localStorage.setItem(KEY_STORAGE, key.trim());
      else localStorage.removeItem(KEY_STORAGE);
    } catch {
      /* ignore */
    }
  }

  async function ask(question: string) {
    const q = question.trim();
    if (!q || loading) return;
    if (chunks.length === 0) {
      setError("Load a document first — paste text, upload a file, or try the sample.");
      return;
    }
    setError("");
    setMessages((m) => [...m, { role: "user", content: q }]);
    setInput("");
    setLoading(true);
    try {
      const top = scoreChunks(q, chunks, 4);
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          context: top.map((c) => c.text),
          apiKey: apiKey.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || `Request failed (${res.status})`);
      setMessages((m) => [...m, { role: "assistant", content: data.answer, sources: top }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">DocuChat</h1>
            <p className="text-sm text-zinc-500">
              Ask questions about your documents — mini-RAG on the Groq LLM API
            </p>
          </div>
          <button
            onClick={() => setShowSettings((s) => !s)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium hover:bg-zinc-100"
          >
            {apiKey ? "API key saved ✓" : "Settings: API key"}
          </button>
        </div>
        {showSettings && (
          <div className="mx-auto max-w-6xl px-4 pb-4">
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4">
              <label className="block text-sm font-medium">Groq API key</label>
              <p className="mt-1 text-xs text-zinc-500">
                Used only for your requests. Stored in your browser only, never on the
                server. Get a free key at console.groq.com/keys. If the server has
                GROQ_API_KEY set, you can leave this empty.
              </p>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => saveKey(e.target.value)}
                placeholder="gsk_..."
                className="mt-2 w-full max-w-md rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}
      </header>

      <div className="mx-auto grid max-w-6xl gap-4 px-4 py-6 md:grid-cols-[340px_1fr]">
        <section className="h-fit rounded-xl border border-zinc-200 bg-white p-4">
          <h2 className="font-semibold">1. Document</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={loadSample}
              className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Try the sample
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-100"
            >
              Upload PDF / .txt / .md
            </button>
            <button
              onClick={() => setPasteOpen((o) => !o)}
              className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-100"
            >
              Paste text
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
                e.target.value = "";
              }}
            />
          </div>
          {pasteOpen && (
            <div className="mt-3">
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={6}
                placeholder="Paste document text here..."
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
              <button
                onClick={() => {
                  if (pasteText.trim()) loadDocument("Pasted text", pasteText);
                  setPasteOpen(false);
                }}
                className="mt-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Use this text
              </button>
            </div>
          )}
          {docTitle && (
            <div className="mt-4 rounded-lg bg-zinc-50 p-3 text-sm">
              <p className="font-medium">{docTitle}</p>
              <p className="mt-1 text-zinc-500">
                {docText.length.toLocaleString()} characters · {chunks.length} chunks
              </p>
              <p className="mt-2 line-clamp-4 text-xs text-zinc-500">{docText.slice(0, 400)}…</p>
            </div>
          )}
          <div className="mt-4">
            <h3 className="text-sm font-medium text-zinc-500">How it works</h3>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-zinc-600">
              <li>Document is split into overlapping chunks in your browser.</li>
              <li>Each question retrieves the top 4 matching chunks, plus the document&apos;s first chunk (front matter).</li>
              <li>
                Groq (openai/gpt-oss-20b) answers using only those excerpts and
                cites its sources.
              </li>
            </ol>
          </div>
        </section>

        <section className="flex flex-col rounded-xl border border-zinc-200 bg-white p-4">
          <h2 className="font-semibold">2. Ask</h2>
          <div className="mt-3 flex min-h-[320px] flex-1 flex-col gap-3 overflow-y-auto">
            {messages.length === 0 && (
              <div className="rounded-lg bg-zinc-50 p-4 text-sm text-zinc-500">
                No questions yet. Load a document, then ask something about it.
                {chunks.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {SAMPLE_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        onClick={() => ask(q)}
                        className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs text-indigo-700 hover:bg-indigo-100"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {messages.map((m, i) => (
              <div
                key={i}
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  m.role === "user"
                    ? "self-end bg-indigo-600 text-white"
                    : "self-start bg-zinc-100 text-zinc-800"
                }`}
              >
                <p className="whitespace-pre-wrap">{m.content}</p>
                {m.sources && m.sources.length > 0 && (
                  <div className="mt-2 border-t border-zinc-200 pt-2 text-xs text-zinc-500">
                    Sources:{" "}
                    {m.sources.map((s) => `Source ${s.id + 1}`).join(", ")}
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="self-start rounded-xl bg-zinc-100 px-4 py-3 text-sm text-zinc-500">
                Thinking…
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
          {error && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
          )}
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about the document..."
              className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              Ask
            </button>
          </form>
        </section>
      </div>

      <footer className="mx-auto max-w-6xl px-4 pb-6 text-center text-xs text-zinc-400">
        Built by Akbar Zaelani Nugroho · Next.js + Groq · Retrieval is keyword-based, no
        embeddings, no database.
      </footer>
    </main>
  );
}
