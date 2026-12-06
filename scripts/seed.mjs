// One-time import of leads from a local JSON file that is NOT committed.
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/seed.mjs seed/leads.json
// The service-role key stays on your machine; never put it in Netlify/Vercel or the repo.
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const [file] = process.argv.slice(2)
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env
if (!file || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/seed.mjs <leads.json>')
  process.exit(1)
}
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
const rows = JSON.parse(readFileSync(file, 'utf8'))
const { error, count } = await db.from('leads').insert(rows, { count: 'exact' })
if (error) throw error
console.log(`Inserted ${count ?? rows.length} leads.`)
