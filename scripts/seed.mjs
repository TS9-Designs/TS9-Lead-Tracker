// One-time import of leads from a local JSON file that is NOT committed.
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/seed.mjs seed/leads.json
// Uses plain fetch, so it works on Node 18 and newer.
// The service-role key stays on your machine; never put it in Netlify/Vercel or the repo.
import { readFileSync } from 'node:fs'

const [file] = process.argv.slice(2)
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: key } = process.env
if (!file || !SUPABASE_URL || !key) {
  console.error('Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/seed.mjs <leads.json>')
  process.exit(1)
}
const base = SUPABASE_URL.replace(/\/+$/, '')
const rows = JSON.parse(readFileSync(file, 'utf8'))

const res = await fetch(`${base}/rest/v1/leads`, {
  method: 'POST',
  headers: {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    Prefer: 'return=minimal',
  },
  body: JSON.stringify(rows),
})
if (!res.ok) {
  console.error(`Failed (${res.status}):`, await res.text())
  process.exit(1)
}
console.log(`Inserted ${rows.length} leads.`)
