import { Anthropic } from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getEmbedding } from "@/lib/gemini";

interface InputMessage {
  role: string;
  content?: string;
}

interface MatchedPhrase {
  id: number;
  district: string;
  standard_bangla: string;
  dialect_text: string;
  dialect_family: string;
  context_notes?: string;
  similarity: number;
}

export async function POST(request: Request) {
  try {
    const { messages } = await request.json();

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json(
        { error: "Invalid request: messages array is required." },
        { status: 400 }
      );
    }

    const openRouterKey = process.env.OPENROUTER_API_KEY;
    const anthropicKey = process.env.ANTHROPIC_API_KEY;

    // Check if we have at least one valid key configuration
    const hasOpenRouter = openRouterKey && openRouterKey !== "your_openrouter_api_key_here";
    const hasAnthropic = anthropicKey && anthropicKey !== "your_anthropic_api_key_here";

    if (!hasOpenRouter && !hasAnthropic) {
      return NextResponse.json(
        {
          error:
            "No chat API credentials configured. Please set either OPENROUTER_API_KEY or ANTHROPIC_API_KEY in your .env.local file.",
        },
        { status: 500 }
      );
    }

    const chatMessages = (messages as InputMessage[])
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content || "",
      }));

    if (chatMessages.length === 0) {
      return NextResponse.json(
        { error: "Invalid request: at least one message is required." },
        { status: 400 }
      );
    }

    const lastUserMessage = chatMessages[chatMessages.length - 1].content;

    // RAG and Dialect detection variables
    let ragContext = "";
    let detectedDialect = "standard";
    let isRagActive = false;

    // Try generating embeddings and running pgvector search
    const geminiKey = process.env.GEMINI_API_KEY;
    const hasGemini = geminiKey && geminiKey !== "your_gemini_api_key_here";
    
    if (hasOpenRouter || hasGemini) {
      try {
        const embedding = await getEmbedding(lastUserMessage);

        const { data: matchedPhrases, error: rpcError } = await supabase.rpc(
          "match_dialect_phrases",
          {
            query_embedding: embedding,
            match_threshold: 0.30, // Lowered to capture phonetic spelling errors from voice speech engines
            match_count: 4,
          }
        );

        if (rpcError) {
          console.error("Supabase RPC error:", rpcError);
        } else if (matchedPhrases && matchedPhrases.length > 0) {
          const typedPhrases = matchedPhrases as MatchedPhrase[];
          isRagActive = true;
          // Determine dialect from the highest-ranked matched phrase
          detectedDialect = typedPhrases[0].dialect_family;

          // Construct RAG Context
          ragContext = "Here are similar regional dialect vocabulary mappings from the verified database:\n";
          typedPhrases.forEach((phrase) => {
            ragContext += `- Dialect Family: ${phrase.dialect_family} (District: ${phrase.district})\n`;
            ragContext += `  Standard Bangla: "${phrase.standard_bangla}"\n`;
            ragContext += `  Dialect Text: "${phrase.dialect_text}"\n`;
            if (phrase.context_notes) {
              ragContext += `  Context: ${phrase.context_notes}\n`;
            }
          });
        }
      } catch (embErr) {
        console.warn(
          "Failed to perform RAG search (possibly invalid credentials):",
          embErr
        );
      }
    } else {
      console.warn(
        "No vector search credentials (OpenRouter or Gemini) configured. Running without RAG support."
      );
    }

    // Build the system prompt dynamically
    let systemPrompt =
      "You are DialectSathi, a helpful, friendly, and culturally aware AI assistant. " +
      "You understand standard Bangla and regional dialects of Bangladesh (including Sylheti, Chittagonian, Noakhali, Barisal, Rangpuri). " +
      "Your default response mode is standard Bangla (standard/Dhaka dialect of Bengali) with a warm, polite, and culturally appropriate tone for Bangladesh. ";

    if (isRagActive && detectedDialect !== "standard") {
      systemPrompt +=
        `\n\n[DIALECT-AWARE CONTEXT ACTIVATED]\n` +
        `The user's query suggests they are using or asking about the "${detectedDialect}" dialect.\n` +
        `Here is RAG context from the Supabase dialect corpus:\n${ragContext}\n` +
        `You MUST respond naturally, fluently, and grammatically correctly in the "${detectedDialect}" dialect. ` +
        `Use the vocabulary mappings provided in the RAG context. Make sure your pronunciation patterns, verb endings, and vocabulary match the "${detectedDialect}" style. ` +
        `If you are unsure of specific words, use standard Bangla but adapted to the "${detectedDialect}" style. Keep the tone warm and native.`;
    } else {
      systemPrompt +=
        `If the user writes or greets you in a dialect (like Sylheti or Chittagonian), even though RAG is not active, ` +
        `try to reply in that dialect to the best of your ability using your internal knowledge. ` +
        `Otherwise, default to standard Bangla.`;
    }

    let reply = "";

    // 1. If OpenRouter is configured, call OpenRouter API (using Claude-3.5-Sonnet)
    if (hasOpenRouter) {
      try {
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openRouterKey}`,
          },
          body: JSON.stringify({
            model: "anthropic/claude-sonnet-5",
            messages: [
              { role: "system", content: systemPrompt },
              ...chatMessages,
            ],
            max_tokens: 1500,
          }),
        });

        const data = await response.json();
        if (response.ok && data?.choices?.[0]?.message?.content) {
          reply = data.choices[0].message.content;
        } else {
          throw new Error(
            data?.error?.message || "Failed to generate chat response from OpenRouter."
          );
        }
      } catch (orErr) {
        console.error("OpenRouter API chat route error:", orErr);
        throw orErr;
      }
    } else {
      // 2. Otherwise, fall back to native Anthropic SDK
      const anthropic = new Anthropic({
        apiKey: anthropicKey!,
      });

      const response = await anthropic.messages.create({
        model: "claude-3-5-sonnet-20241022",
        max_tokens: 1500,
        system: systemPrompt,
        messages: chatMessages,
      });

      const textBlock = response.content.find((block) => block.type === "text");
      reply = textBlock && "text" in textBlock ? textBlock.text : "";
    }

    if (!reply) {
      return NextResponse.json(
        { error: "Received empty response from AI model." },
        { status: 500 }
      );
    }

    // Log the conversation asynchronously in Supabase
    supabase
      .from("conversation_logs")
      .insert({
        input_text: lastUserMessage,
        detected_dialect: detectedDialect,
        response_text: reply,
      })
      .then(({ error: logError }) => {
        if (logError) {
          console.error("Failed to write conversation log:", logError);
        }
      });

    return NextResponse.json({
      reply,
      detectedDialect,
      isRagActive,
    });
  } catch (error) {
    console.error("Error in Claude API Chat Route:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Internal server error occurred.";
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
