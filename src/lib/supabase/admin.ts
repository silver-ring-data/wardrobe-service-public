import 'server-only';
import { createClient } from '@supabase/supabase-js';

// 로그인 붙이기 전까지는 서버에서만 service role 키로 접근한다 (브라우저로 키가 나가지 않음).
export const supabaseEnabled = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
export const BUCKET = process.env.SUPABASE_BUCKET || 'wardrobe';

export function adminClient() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
}
