import { createClient, SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";
const supabaseServiceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  "";

export const SUPABASE_BUCKETS = {
  videos: "cyberlynx-videos",
  materials: "cyberlynx-materials",
  paymentProofs: "cyberlynx-payment-proofs",
} as const;

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseServiceKey);
}

const globalForSupa = globalThis as unknown as {
  __clxSupaAdmin?: SupabaseClient;
  __clxSupaPublic?: SupabaseClient;
};

/**
 * Server-side Supabase client using secret / service_role key (never expose to browser).
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseServiceKey) return null;
  if (!globalForSupa.__clxSupaAdmin) {
    globalForSupa.__clxSupaAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return globalForSupa.__clxSupaAdmin;
}

/**
 * Public Supabase client using publishable / anon key (subject to Postgres RLS).
 */
export function getSupabasePublic(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  if (!globalForSupa.__clxSupaPublic) {
    globalForSupa.__clxSupaPublic = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return globalForSupa.__clxSupaPublic;
}

export async function uploadBufferToSupabaseStorage(params: {
  bucket: string;
  objectPath: string;
  buffer: Buffer;
  contentType: string;
}): Promise<{ ok: boolean; path: string; error?: string }> {
  const client = getSupabaseAdmin();
  if (!client) {
    return { ok: false, path: params.objectPath, error: "Supabase service key not configured" };
  }

  const { error } = await client.storage
    .from(params.bucket)
    .upload(params.objectPath, params.buffer, {
      contentType: params.contentType,
      upsert: true,
    });

  if (error) {
    return { ok: false, path: params.objectPath, error: error.message };
  }
  return { ok: true, path: params.objectPath };
}

export async function createSupabaseStorageSignedUrl(params: {
  bucket: string;
  objectPath: string;
  ttlSeconds?: number;
}): Promise<string | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;

  const { data, error } = await client.storage
    .from(params.bucket)
    .createSignedUrl(params.objectPath, params.ttlSeconds ?? 300);

  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
