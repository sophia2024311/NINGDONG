import { createClient } from '@supabase/supabase-js'

// service role key는 서버(API 라우트)에서만 사용하세요.
// .env.local
//   SUPABASE_SERVICE_ROLE_KEY=xxxx   <- NEXT_PUBLIC 접두어 절대 붙이지 말 것
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )
}
