import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getEmbedding } from "@/lib/gemini";

// Force dynamic execution for administrative endpoints
export const dynamic = "force-dynamic";

const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || "admin123";

/**
 * GET handler to retrieve unverified dialect phrases for moderation review.
 */
export async function GET(request: Request) {
  try {
    const passcode = request.headers.get("x-admin-passcode");

    if (passcode !== ADMIN_PASSCODE) {
      return NextResponse.json({ error: "অননুমোদিত অ্যাক্সেস (Unauthorized passcode)." }, { status: 401 });
    }

    const { data: phrases, error: fetchError } = await supabase
      .from("dialect_phrases")
      .select("id, district, standard_bangla, dialect_text, dialect_family, context_notes, source, created_at")
      .eq("verified", false)
      .order("created_at", { ascending: false });

    if (fetchError) {
      throw new Error(`Failed to fetch moderation queue: ${fetchError.message}`);
    }

    return NextResponse.json({ phrases });
  } catch (error) {
    console.error("Error in Admin GET Route:", error);
    const msg = error instanceof Error ? error.message : "Internal server error.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/**
 * POST handler to approve (vectorize & verify) or reject (delete) a submitted phrase.
 */
export async function POST(request: Request) {
  try {
    const passcode = request.headers.get("x-admin-passcode");
    if (passcode !== ADMIN_PASSCODE) {
      return NextResponse.json({ error: "অননুমোদিত অ্যাক্সেস (Unauthorized passcode)." }, { status: 401 });
    }

    const { id, action, edited_district, edited_standard, edited_dialect, edited_notes } = await request.json();

    if (!id || !action) {
      return NextResponse.json({ error: "ID and Action are required." }, { status: 400 });
    }

    if (action === "delete") {
      const { error: deleteError } = await supabase
        .from("dialect_phrases")
        .delete()
        .eq("id", id);

      if (deleteError) {
        throw new Error(`Failed to delete record: ${deleteError.message}`);
      }

      return NextResponse.json({ success: true, message: "শব্দটি সফলভাবে বাতিল করা হয়েছে।" });
    }

    if (action === "verify") {
      // 1. Fetch current record
      const { data: phrase, error: getError } = await supabase
        .from("dialect_phrases")
        .select("*")
        .eq("id", id)
        .single();

      if (getError || !phrase) {
        throw new Error(`Failed to fetch record for verification: ${getError?.message}`);
      }

      // Merge edits if provided by admin
      const targetStandard = edited_standard ? edited_standard.trim() : phrase.standard_bangla;
      const targetDialect = edited_dialect ? edited_dialect.trim() : phrase.dialect_text;
      const targetDistrict = edited_district ? edited_district.trim() : phrase.district;
      const targetNotes = edited_notes ? edited_notes.trim() : phrase.context_notes;

      // 2. Generate 3072-dimensional vector embedding dynamically in real-time
      const embedding = await getEmbedding(targetStandard);

      // 3. Update embedding and set verified to true
      const { error: updateError } = await supabase
        .from("dialect_phrases")
        .update({
          standard_bangla: targetStandard,
          dialect_text: targetDialect,
          district: targetDistrict,
          context_notes: targetNotes,
          embedding,
          verified: true
        })
        .eq("id", id);

      if (updateError) {
        throw new Error(`Failed to verify and write embedding: ${updateError.message}`);
      }

      return NextResponse.json({
        success: true,
        message: "শব্দটি সফলভাবে অনুমোদিত ও ডাটাবসে যুক্ত করা হয়েছে!",
      });
    }

    return NextResponse.json({ error: "Invalid action specified." }, { status: 400 });
  } catch (error) {
    console.error("Error in Admin POST Route:", error);
    const msg = error instanceof Error ? error.message : "Internal server error.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
