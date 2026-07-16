import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getEmbedding } from "@/lib/gemini";

// Disable caching for this administrative API route
export const dynamic = "force-dynamic";

/**
 * GET handler to synchronize embeddings for seeded database phrases.
 * Queries all phrases where embedding is null, generates their vector representations,
 * and saves them back to Supabase.
 */
export async function GET() {
  try {
    // 1. Fetch phrases that do not have an embedding
    const { data: phrases, error: fetchError } = await supabase
      .from("dialect_phrases")
      .select("id, standard_bangla")
      .is("embedding", null);

    if (fetchError) {
      throw new Error(`Failed to fetch database phrases: ${fetchError.message}`);
    }

    if (!phrases || phrases.length === 0) {
      return NextResponse.json({
        message: "No phrases found with missing embeddings. All records are up-to-date!",
        updatedCount: 0,
      });
    }

    let updatedCount = 0;
    const errors: string[] = [];

    // 2. Generate and write embeddings
    for (const phrase of phrases) {
      try {
        // Generate embedding from standard Bangla text
        const embedding = await getEmbedding(phrase.standard_bangla);

        const { error: updateError } = await supabase
          .from("dialect_phrases")
          .update({ embedding })
          .eq("id", phrase.id);

        if (updateError) {
          errors.push(
            `Failed to write vector for ID ${phrase.id}: ${updateError.message}`
          );
        } else {
          updatedCount++;
        }
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : "Unknown error during embedding generation.";
        errors.push(
          `Failed to process standard text for ID ${phrase.id}: ${errorMessage}`
        );
      }
    }

    return NextResponse.json({
      message: `Embedding synchronization complete. Updated ${updatedCount} out of ${phrases.length} records.`,
      updatedCount,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    console.error("Error in sync-embeddings API Route:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Internal server error occurred.";
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
