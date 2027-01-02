import { createBrowserClient } from "@supabase/ssr";
import { supabaseKey, supabaseUrl } from "./env";

let browserClient: ReturnType<typeof createBrowserClient> | undefined;

export function createClient() {
  if (!browserClient) browserClient = createBrowserClient(supabaseUrl(), supabaseKey());
  return browserClient;
}
