# Implementation Plan: DialectSathi (Phase 2 - Supabase & Dialect RAG)

In this phase, we connect our Next.js application to the Supabase database. We will use the Gemini API (`text-embedding-004`) to generate 768-dimensional embeddings for dialect phrases and perform RAG retrieval to adapt Claude's responses to regional dialects (Sylheti and Chittagonian).

---

## User Review Required

> [!IMPORTANT]
> **1. Dependencies & Connection Settings**
> We will add your provided Supabase credentials to [.env.local](file:///d:/build%20Ai_model/.env.local):
> *   `NEXT_PUBLIC_SUPABASE_URL=https://hcukyiiktjyogbvoyjwo.supabase.co`
> *   `NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`
> We will also need a **`GEMINI_API_KEY`** in [.env.local](file:///d:/build%20Ai_model/.env.local) to generate embeddings.
>
> **2. Dual-AI Configuration**
> *   **Gemini API**: Used to generate vector embeddings (`text-embedding-004`) and lightweight dialect detection (it can also be used as a backup generator).
> *   **Claude API**: Retained for the main conversational engine, fed with RAG context from the Supabase database.

---

## Open Questions

> [!NOTE]
> 1. Do you have a `GEMINI_API_KEY` available to add to your [.env.local](file:///d:/build%20Ai_model/.env.local) file, or should we use standard text-based matching if you do not have a Gemini key? (Vector matching is highly recommended for semantic match accuracy).

---

## Proposed Changes

We will implement the dialect layer inside `d:\build Ai_model` across the following files:

### 1. Credentials & Database Client
Update environment variables and write the database client.
*   `[MODIFY]` [.env.local](file:///d:/build%20Ai_model/.env.local) - Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and a placeholder for `GEMINI_API_KEY`.
*   `[NEW]` [src/lib/supabase.ts](file:///d:/build%20Ai_model/src/lib/supabase.ts) - Initializing Supabase client.

### 2. Gemini Embedding Service
Add package `@google/generative-ai` and set up the embedding generation utility.
*   `[NEW]` [src/lib/gemini.ts](file:///d:/build%20Ai_model/src/lib/gemini.ts) - Helper to call Gemini for generating 768-dimension vectors.
*   `[NEW]` [src/app/api/sync-embeddings/route.ts](file:///d:/build%20Ai_model/src/app/api/sync-embeddings/route.ts) - A maintenance API route. When triggered (via browser or GET request), it generates embeddings for all seeded database phrases where `embedding` is null, updating them in Supabase.

### 3. Dialect-Aware Chat Orchestration
Modify our core backend API to integrate dialect detection and RAG vector searches.
*   `[MODIFY]` [src/app/api/chat/route.ts](file:///d:/build%20Ai_model/src/app/api/chat/route.ts):
    1.  **Dialect Detection**: Let Claude/Gemini identify if the user input contains Sylheti or Chittagonian terms.
    2.  **Vector Search**: Embed the user's input using Gemini and run `match_dialect_phrases` in Supabase to fetch regional phrases.
    3.  **System Prompt Adaptation**: Inject matching regional vocabulary and instruct Claude to adapt its response to the detected dialect.

### 4. Interactive UI Enhancements
Update the client-side chat interface to display detected dialects and regional mappings.
*   `[MODIFY]` [src/app/page.tsx](file:///d:/build%20Ai_model/src/app/page.tsx) - Display a small, elegant badge indicating the detected/selected dialect, and a list of matched RAG phrases (dialect tips) for the user's reference.

---

## Verification Plan

### Automated Verification
*   We will run `npm install @supabase/supabase-js @google/generative-ai` to add dependencies.
*   We will run `npm run build` to verify proper TypeScript types.

### Manual Verification
1.  **Sync Embeddings**: Trigger `/api/sync-embeddings` and check Supabase to ensure all seed phrases now contain 768-dimension floats.
2.  **Dialect RAG Chat**: Chat with phrases like "ভালা আছইন নি?" (Sylheti) and verify that the app:
    *   Detects "Sylheti".
    *   Fetches the match "কেমন আছেন? -> ভালা আছইন নি?".
    *   Replies back with Sylheti vocabulary integration.
