const fallbackUrl = "https://udncafnqdbjlasdhdwiu.supabase.co";
const fallbackKey = "sb_publishable_iWgsWnBVKHoRMrWS4yftzQ_g5XYuU9z";

export function supabaseUrl() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || fallbackUrl;
}

export function supabaseKey() {
  return process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || fallbackKey;
}

export function supabaseConfigured() {
  return Boolean(supabaseUrl() && supabaseKey());
}
