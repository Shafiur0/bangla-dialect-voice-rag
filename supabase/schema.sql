-- ==========================================
-- DialectSathi Supabase Database Schema
-- Phase 2 Setup (Updated for 3072-dimension OpenRouter Embeddings)
-- ==========================================

-- 1. Enable pgvector extension for semantic similarity search
create extension if not exists vector;

-- 2. Dialect Regions Table
create table if not exists dialect_regions (
    id bigint primary key generated always as identity,
    district_name text not null unique,
    division text not null,
    dialect_family text not null, -- e.g., 'sylheti', 'chittagonian', 'noakhali', 'barisal', 'rangpuri'
    notes text,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 3. Dialect Phrases Table (The RAG Corpus Dictionary)
-- Note: No HNSW index is created on the embedding column because pgvector indexes
-- have a limit of 2000 dimensions, and google/gemini-embedding-001 has 3072 dimensions.
-- Since the corpus size is small, exact flat search is extremely fast and accurate.
create table if not exists dialect_phrases (
    id bigint primary key generated always as identity,
    district text not null,
    standard_bangla text not null,
    dialect_text text not null,
    dialect_family text not null,
    context_notes text,
    source text default 'seed' not null,
    verified boolean default false not null,
    -- 3072 dimensions corresponds to OpenRouter's 'google/gemini-embedding-001' model
    embedding vector(3072), 
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 4. Conversation Logs Table
create table if not exists conversation_logs (
    id bigint primary key generated always as identity,
    user_id text,
    input_text text not null,
    detected_dialect text,
    response_text text not null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 5. Postgres RPC function for RAG matching
-- Searches verified phrases using cosine similarity (1 - cosine distance)
create or replace function match_dialect_phrases (
  query_embedding vector(3072),
  match_threshold float,
  match_count int,
  filter_dialect_family text default null
)
returns table (
  id bigint,
  district text,
  standard_bangla text,
  dialect_text text,
  dialect_family text,
  context_notes text,
  similarity float
)
language sql stable
as $$
  select
    id,
    district,
    standard_bangla,
    dialect_text,
    dialect_family,
    context_notes,
    1 - (embedding <=> query_embedding) as similarity
  from dialect_phrases
  where 
    verified = true
    and (filter_dialect_family is null or dialect_family = filter_dialect_family)
    and embedding is not null
    and 1 - (embedding <=> query_embedding) > match_threshold
  order by embedding <=> query_embedding
  limit match_count;
$$;

-- ==========================================
-- SEED DATA SETUP
-- ==========================================

-- Seed Dialect Regions
insert into dialect_regions (district_name, division, dialect_family, notes) values
('Sylhet', 'Sylhet', 'sylheti', 'সিলেটি উপভাষা অঞ্চল'),
('Chittagong', 'Chittagong', 'chittagonian', 'চাটগাঁইয়া উপভাষা অঞ্চল'),
('Noakhali', 'Chittagong', 'noakhali', 'নোয়াখালী উপভাষা অঞ্চল'),
('Barisal', 'Barisal', 'barisal', 'বরিশাল উপভাষা অঞ্চল'),
('Rangpur', 'Rangpur', 'rangpuri', 'রংপুরী উপভাষা অঞ্চল')
on conflict (district_name) do nothing;

-- Seed Dialect Phrases (Initially with null embeddings)
-- Note: A backend script will generate and update these embeddings via Gemini API

-- --- SYLHETI SEEDS ---
insert into dialect_phrases (district, standard_bangla, dialect_text, dialect_family, context_notes, verified) values
('Sylhet', 'কেমন আছেন?', 'ভালা আছইন নি?', 'sylheti', 'সাধারণ সম্ভাষণ (সম্মানসূচক)', true),
('Sylhet', 'তুমি কেমন আছো?', 'ভালা আছ নি?', 'sylheti', 'সাধারণ সম্ভাষণ (সাধারণ)', true),
('Sylhet', 'আমি ভালো আছি।', 'আমি ভালা আছি।', 'sylheti', 'উত্তর', true),
('Sylhet', 'কোথায় যাচ্ছেন?', 'কুয়াই যারাইন?', 'sylheti', 'জিজ্ঞাসা (সম্মানসূচক)', true),
('Sylhet', 'কোথায় যাচ্ছো?', 'কই যাও?', 'sylheti', 'জিজ্ঞাসা (সাধারণ)', true),
('Sylhet', 'ভাত খেয়েছেন?', 'ভাত খাইছইন নি?', 'sylheti', 'জিজ্ঞাসা', true),
('Sylhet', 'আপনার নাম কী?', 'আপনার নাম কিতা?', 'sylheti', 'জিজ্ঞাসা', true),
('Sylhet', 'তাড়াতাড়ি এসো।', 'উতালা করি আও।', 'sylheti', 'অনুরোধ/আদেশ', true),
('Sylhet', 'আমার ক্ষুধা লেগেছে।', 'আমার পেটো ভুক লাগছে।', 'sylheti', 'শারীরিক অনুভূতি', true),
('Sylhet', 'বৃষ্টি হচ্ছে।', 'মেঘ দিয়া ও।', 'sylheti', 'আবহাওয়া', true)
on conflict do nothing;

-- --- CHITTAGONIAN SEEDS ---
insert into dialect_phrases (district, standard_bangla, dialect_text, dialect_family, context_notes, verified) values
('Chittagong', 'কেমন আছেন?', 'ভালা আছেন নি?', 'chittagonian', 'সাধারণ সম্ভাষণ', true),
('Chittagong', 'আমি ভালো আছি।', 'আঁই ভালা আছি।', 'chittagonian', 'উত্তর', true),
('Chittagong', 'কোথায় যাচ্ছেন?', 'হঁডে যার ন?', 'chittagonian', 'জিজ্ঞাসা (সম্মানসূচক)', true),
('Chittagong', 'কোথায় যাচ্ছো?', 'হঁডে যাও?', 'chittagonian', 'জিজ্ঞাসা (সাধারণ)', true),
('Chittagong', 'ভাত খেয়েছেন?', 'ভাত খাইয়োন নি?', 'chittagonian', 'জিজ্ঞাসা', true),
('Chittagong', 'আপনার নাম কী?', 'তোঁয়ার নাম কিত্তে?', 'chittagonian', 'জিজ্ঞাসা', true),
('Chittagong', 'আমার ক্ষুধা লেগেছে।', 'আঁত্তার পেডত ভুক লাগের।', 'chittagonian', 'শারীরিক অনুভূতি', true),
('Chittagong', 'বৃষ্টি হচ্ছে।', 'ঝড় অদ্দে।', 'chittagonian', 'আবহাওয়া', true),
('Chittagong', 'তাড়াতাড়ি এসো।', 'তাড়াতাড়ি আয়ো।', 'chittagonian', 'অনুরোধ/আদেশ', true),
('Chittagong', 'কেন কাঁদছো?', 'ক্যায়া কান্দো?', 'chittagonian', 'জিজ্ঞাসা', true)
on conflict do nothing;
