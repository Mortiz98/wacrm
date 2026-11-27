import { createClient } from './node_modules/@supabase/supabase-js/dist/index.mjs'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
const sb = createClient(url, key)

// ¿Quiénes recibieron recordatorio entre 20 oct y 2 nov?
const { data: recs } = await sb.from('messages')
  .select(`
    created_at, status, template_name,
    conversations ( contacts ( name, phone ) )
  `)
  .eq('template_name', 'recordatorio_vencimiento')
  .gte('created_at', '2026-10-20')
  .order('created_at')

console.log('=== RECORDATORIOS enviados 20 oct – hoy ===')
for (const m of recs ?? []) {
  console.log(m.created_at.slice(5, 16), '|', m.status.padEnd(9), '|', (m.conversations?.contacts?.name || '?').padEnd(25).slice(0, 25), '|', m.conversations?.contacts?.phone)
}
process.exit(0)
