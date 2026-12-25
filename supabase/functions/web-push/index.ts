import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { userPassedOptionalMfa } from '../_shared/optional-mfa.ts'

const url = Deno.env.get('SUPABASE_URL')!
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const publicKey = Deno.env.get('WEB_PUSH_PUBLIC_KEY')
const privateKey = Deno.env.get('WEB_PUSH_PRIVATE_KEY')
const cronKey = Deno.env.get('WEB_PUSH_CRON_KEY')
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (status: number, extra = {}) => Response.json({ ok: status === 200, ...extra }, { status, headers })
type Device = { endpoint: string; keys: { auth: string; p256dh: string } }
type Job = Device & { device_id: string; event_key: string; event_id: string; kind: string }

function valid(device?: Device): device is Device {
  if (!device || typeof device.endpoint !== 'string' || device.endpoint.length > 2048) return false
  // Only permit browser push services, never arbitrary URLs supplied by a client.
  return /^https:\/\/(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)\/[^\s#]+$/.test(device.endpoint)
    && /^[\w-]{22}$/.test(device.keys?.auth) && /^[\w-]{87}$/.test(device.keys?.p256dh)
}

async function send(device: Device, payload: string) {
  if (!valid(device)) return 410
  try {
    const details = webpush.generateRequestDetails(device, payload, {
      TTL: 3600, vapidDetails: { subject: 'https://www.skeyapp.com', publicKey, privateKey },
    })
    const response = await fetch(device.endpoint, {
      method: 'POST', headers: details.headers, body: details.body, redirect: 'error', signal: AbortSignal.timeout(6000),
    })
    await response.body?.cancel()
    return response.status
  } catch { return 503 }
}

async function dispatch() {
  const { data, error } = await admin.rpc('claim_web_push')
  if (error) return reply(503)
  const jobs = data as Job[]
  let failed = 0
  for (let i = 0; i < jobs.length; i += 8) {
    await Promise.all(jobs.slice(i,i+8).map(async job => {
      const status = await send(job, JSON.stringify({ kind: job.kind, eventId: job.event_id }))
      if (status === 404 || status === 410) {
        await admin.from('web_push_devices').delete().eq('id',job.device_id)
      } else if (status >= 200 && status < 300) {
        const saved = await admin.from('web_push_deliveries').update({ sent_at: new Date().toISOString() })
          .eq('device_id',job.device_id).eq('event_key',job.event_key)
        if (saved.error) failed++
      } else failed++
    }))
  }
  return reply(failed ? 503 : 200, { attempted: jobs.length, failed })
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers })
  if (request.method !== 'POST') return reply(405)
  if (!publicKey || !privateKey || !cronKey || cronKey.length < 32) return reply(503)
  if (request.headers.get('x-skey-cron') === cronKey) return dispatch()
  const authorization = request.headers.get('authorization')
  if (!authorization) return reply(401)
  const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authorization } } })
  const { data: { user }, error } = await client.auth.getUser()
  if (error || !user) return reply(401)
  if (!await userPassedOptionalMfa(client)) return reply(403)
  const { action, subscription } = await request.json().catch(() => null) ?? {}
  if (!subscription && action === 'status') return reply(200, { publicKey, enabled: false })
  if (!valid(subscription)) return reply(400)
  const { endpoint, keys: { auth, p256dh } } = subscription
  const devices = () => admin.from('web_push_devices')
  const existing = await devices().select('id,keys').eq('user_id',user.id).eq('endpoint',endpoint).maybeSingle()
  if (existing.error) return reply(503)
  const device = existing.data
  if (action === 'status') return reply(200, { publicKey, enabled: Boolean(device) })
  if (action === 'enable') {
    if (device) return reply(200)
    const { error } = await devices().insert({ user_id: user.id, endpoint, keys: { auth, p256dh } })
    return reply(error ? 409 : 200)
  }
  if (!device) return reply(action === 'disable' ? 200 : 404)
  if (action === 'disable') {
    const { error } = await devices().delete().eq('id',device.id)
    return reply(error ? 503 : 200)
  }
  if (action !== 'test') return reply(400)
  const limit = await devices().update({ tested_at: new Date().toISOString() }).eq('id',device.id)
    .or('tested_at.is.null,tested_at.lt.' + new Date(Date.now()-15000).toISOString()).select('id')
  if (!limit.data?.length) return reply(429)
  const status = await send({ endpoint, keys: device.keys }, 'test')
  if (status === 404 || status === 410) await devices().delete().eq('id',device.id)
  return reply(status >= 200 && status < 300 ? 200 : 502)
})
