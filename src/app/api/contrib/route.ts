import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

/**
 * POST handler to submit a community dialect phrase.
 * Inserts the raw text fields into the database with verified = false.
 */
export async function POST(request: Request) {
  try {
    const { district, standard_bangla, dialect_text, dialect_family, context_notes } =
      await request.json();

    if (!district || !standard_bangla || !dialect_text || !dialect_family) {
      return NextResponse.json(
        { error: "সবগুলো ঘর পূরণ করা আবশ্যক (All text fields are required)." },
        { status: 400 }
      );
    }

    // Insert the row into Supabase
    const { error: insertError } = await supabase.from("dialect_phrases").insert({
      district: district.trim(),
      standard_bangla: standard_bangla.trim(),
      dialect_text: dialect_text.trim(),
      dialect_family: dialect_family.trim(),
      context_notes: context_notes ? context_notes.trim() : null,
      source: "community",
      verified: false, // Must be approved by admin to get RAG embeddings
    });

    if (insertError) {
      throw new Error(`Failed to save contribution: ${insertError.message}`);
    }

    return NextResponse.json({
      success: true,
      message: "আপনার অবদান সফলভাবে জমা হয়েছে! এডমিন এটি যাচাই করার পর যুক্ত হবে।",
    });
  } catch (error) {
    console.error("Error in Contribution API Route:", error);
    const msg = error instanceof Error ? error.message : "Internal server error occurred.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
