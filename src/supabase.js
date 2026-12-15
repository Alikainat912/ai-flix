import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// GitHub's Android test build may not have the production Supabase
// environment variables. Use a syntactically valid placeholder so the
// catalogue can still render from its built-in fallback data instead of
// crashing at module initialization. Authentication and live catalogue
// requests require the real values to be configured in the build environment.
const configuredUrl = supabaseUrl || "https://placeholder.supabase.co";
const configuredKey = supabaseKey || "placeholder-anon-key";

export const supabase = createClient(configuredUrl, configuredKey);
