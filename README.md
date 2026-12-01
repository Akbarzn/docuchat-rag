# DocuChat — Ask your documents (mini-RAG)

A small RAG chatbot: paste or upload a document (PDF, .txt, .md), then ask
questions about it. Answers come from the Groq LLM API
(`openai/gpt-oss-20b`), grounded in the retrieved document excerpts.

## How it works

1. The document is split into overlapping chunks in the browser.
2. Each question is matched against the chunks by keyword overlap; the top 4
   chunks are sent to the model as context, plus the document's first chunk
   (front matter — title, DOI, dates — which rarely wins on keyword overlap
   but is where metadata questions are answered). No embeddings, no database.
3. The model answers using only those excerpts and cites its sources.

## Run locally

```bash
npm install
cp .env.example .env   # put your Groq key in GROQ_API_KEY (optional)
npm run dev            # http://localhost:3000
```

Without `GROQ_API_KEY`, the app still works: paste a Groq API key in the
settings panel (the key is stored only in your browser and sent with each
request; it is never stored on the server). Get a free key at
https://console.groq.com/keys.

## Deploy (Vercel)

Import this repo as a Vercel project and set the `GROQ_API_KEY`
environment variable. No other setup needed.

## Stack

Next.js (App Router) + Tailwind CSS. PDF text extraction runs in the browser
with pdfjs-dist. LLM calls go through the Groq OpenAI-compatible API.
