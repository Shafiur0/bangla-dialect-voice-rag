import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getEmbedding } from "@/lib/gemini";

export const dynamic = "force-dynamic";

const noakhaliPhrases = [
  {
    district: "Noakhali",
    standard_bangla: "কেমন আছেন?",
    dialect_text: "ভালা আছোইন নি?",
    dialect_family: "noakhali",
    context_notes: "সাধারণ সম্ভাষণ (সম্মানসূচক)",
    verified: true
  },
  {
    district: "Noakhali",
    standard_bangla: "তুমি কেমন আছো?",
    dialect_text: "ভালা আছ নি?",
    dialect_family: "noakhali",
    context_notes: "সাধারণ সম্ভাষণ (সাধারণ)",
    verified: true
  },
  {
    district: "Noakhali",
    standard_bangla: "আমি ভালো আছি।",
    dialect_text: "আঁই ভালা আছি।",
    dialect_family: "noakhali",
    context_notes: "উত্তর",
    verified: true
  },
  {
    district: "Noakhali",
    standard_bangla: "কোথায় যাচ্ছেন?",
    dialect_text: "হণ্ডে যাইতাছেন?",
    dialect_family: "noakhali",
    context_notes: "জিজ্ঞাসা (সম্মানসূচক)",
    verified: true
  },
  {
    district: "Noakhali",
    standard_bangla: "কোথায় যাচ্ছো?",
    dialect_text: "হণ্ডে যাও?",
    dialect_family: "noakhali",
    context_notes: "জিজ্ঞাসা (সাধারণ)",
    verified: true
  },
  {
    district: "Noakhali",
    standard_bangla: "ভাত খেয়েছেন?",
    dialect_text: "ভাত খাইছেন নি?",
    dialect_family: "noakhali",
    context_notes: "ভাত খাওয়ার জিজ্ঞাসা",
    verified: true
  },
  {
    district: "Noakhali",
    standard_bangla: "আপনার নাম কী?",
    dialect_text: "নের নাম কিতা?",
    dialect_family: "noakhali",
    context_notes: "নাম জিজ্ঞাসা",
    verified: true
  },
  {
    district: "Noakhali",
    standard_bangla: "আমার ক্ষুধা লেগেছে।",
    dialect_text: "আঁরে ক্ষিদা লাগছে।",
    dialect_family: "noakhali",
    context_notes: "শারীরিক অনুভূতি",
    verified: true
  },
  {
    district: "Noakhali",
    standard_bangla: "বৃষ্টি হচ্ছে।",
    dialect_text: "মেঘ হরতাছে।",
    dialect_family: "noakhali",
    context_notes: "আবহাওয়া",
    verified: true
  },
  {
    district: "Noakhali",
    standard_bangla: "তাড়াতাড়ি এসো।",
    dialect_text: "হালতি করি আও।",
    dialect_family: "noakhali",
    context_notes: "অনুরোধ/আদেশ",
    verified: true
  },
  {
    district: "Noakhali",
    standard_bangla: "কেন কাঁদছো?",
    dialect_text: "কিয়েল্লাই কান্দো?",
    dialect_family: "noakhali",
    context_notes: "কান্নার কারণ জিজ্ঞাসা",
    verified: true
  },
  {
    district: "Noakhali",
    standard_bangla: "আমাকে একটু পানি দিন।",
    dialect_text: "আঁরে এক্কানা হানি দেন।",
    dialect_family: "noakhali",
    context_notes: "অনুরোধ (পানি চাওয়া)",
    verified: true
  },
  {
    district: "Noakhali",
    standard_bangla: "সে চলে গেছে।",
    dialect_text: "হেতি চলি গেছে।",
    dialect_family: "noakhali",
    context_notes: "অন্য ব্যক্তির বিদায়",
    verified: true
  }
];

export async function GET() {
  try {
    const errors: string[] = [];
    const insertedPhrases: string[] = [];

    for (const phrase of noakhaliPhrases) {
      // 1. Check if phrase already exists
      const { data: existing, error: queryError } = await supabase
        .from("dialect_phrases")
        .select("id")
        .eq("dialect_text", phrase.dialect_text)
        .eq("dialect_family", "noakhali")
        .maybeSingle();

      if (queryError) {
        errors.push(`Query failed for ${phrase.dialect_text}: ${queryError.message}`);
        continue;
      }

      if (existing) {
        continue;
      }

      // 2. Generate embedding from standard translation text
      const embedding = await getEmbedding(phrase.standard_bangla);

      // 3. Insert record with embedding
      const { error: insertError } = await supabase
        .from("dialect_phrases")
        .insert({
          ...phrase,
          embedding
        });

      if (insertError) {
        errors.push(`Failed to insert ${phrase.dialect_text}: ${insertError.message}`);
      } else {
        insertedPhrases.push(phrase.dialect_text);
      }
    }

    return NextResponse.json({
      message: `Noakhali dialect seeds populated successfully!`,
      insertedCount: insertedPhrases.length,
      insertedPhrases,
      errors: errors.length > 0 ? errors : undefined
    });
  } catch (error) {
    console.error("Noakhali seed error:", error);
    const msg = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
