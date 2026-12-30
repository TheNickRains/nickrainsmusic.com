import assert from 'node:assert/strict'
import { createServer as createHttpServer } from 'node:http'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const vite = await createServer({
  configFile: false, appType: 'custom',
  server: { middlewareMode: true, hmr: { server: createHttpServer() } },
})
after(() => vite.close())
const { calendarAppLinks } = await vite.ssrLoadModule('/src/components/CalendarOptions.tsx')
const { onRequestGet, onRequestHead } = await vite.ssrLoadModule('/functions/api/ics.ts')
const id = '00000000-0000-4000-8000-000000000001'
const event = {
  showPath: 'shows/' + id, title: 'Nick Rains — Keys & Strings', location: 'Keys & Strings, 2 Peña St, Key West, FL',
  showAt: '2027-01-01T02:00:00Z', timeZone: 'America/New_York', detailsUrl: 'https://nickrainsmusic.com/#tour',
}

test('the provider links open the same show at its exact instant', () => {
  const links = calendarAppLinks(event)
  const apple = new URL(links.apple), google = new URL(links.google), outlook = new URL(links.outlook)
  assert.equal(apple.href, 'webcal://nickrainsmusic.com/api/ics?tour=' + id + '&subscribe=1')
  assert.equal(google.origin + google.pathname, 'https://calendar.google.com/calendar/r/eventedit')
  assert.equal(google.searchParams.get('dates'), '20270101T020000Z/20270101T020000Z')
  assert.equal(google.searchParams.get('stz'), event.timeZone)
  assert.equal(google.searchParams.get('ctz'), event.timeZone)
  assert.equal(google.searchParams.get('etz'), event.timeZone)
  assert.equal(google.searchParams.get('text'), event.title)
  assert.equal(outlook.origin + outlook.pathname, 'https://outlook.live.com/calendar/0/deeplink/compose')
  assert.equal(outlook.searchParams.get('startdt'), event.showAt)
  assert.equal(outlook.searchParams.has('enddt'), false)
  assert.equal(outlook.searchParams.get('subject'), event.title)
  for (const provider of [google, outlook]) assert.equal(provider.searchParams.get('location'), event.location)
})

test('a subscription reflects rescheduling, removal, and a temporary source failure', async () => {
  const originalFetch = globalThis.fetch
  const request = new Request('https://nickrainsmusic.com/api/ics?tour=' + id + '&subscribe=1')
  const booking = { id, venue: 'Keys & Strings', address: '2 Peña St', city: 'Key West', region: 'FL', showAt: event.showAt }
  let shows = [booking]
  try {
    globalThis.fetch = async () => Response.json({ shows })
    const active = await onRequestGet({ request })
    assert.equal(active.headers.get('content-disposition'), 'inline')
    assert.match(active.headers.get('content-type'), /^text\/calendar/)
    const initial = await active.text()
    assert.ok(initial.includes('UID:' + id + '@live.nickrainsmusic.com'))
    assert.match(initial, /DTSTART:20270101T020000Z/)
    assert.match(initial, /TRIGGER:-P1D/)
    assert.equal((await onRequestHead({ request })).headers.get('content-disposition'), 'inline')
    booking.showAt = '2027-01-03T03:00:00Z'
    const changed = await (await onRequestGet({ request })).text()
    assert.ok(changed.includes('UID:' + id + '@live.nickrainsmusic.com'))
    assert.match(changed, /DTSTART:20270103T030000Z/)
    shows = []
    const removed = await onRequestGet({ request })
    assert.equal(removed.status, 200)
    const body = await removed.text()
    assert.match(body, /BEGIN:VCALENDAR/)
    assert.doesNotMatch(body, /BEGIN:VEVENT/)
    globalThis.fetch = async () => new Response(null, { status: 503 })
    assert.equal((await onRequestGet({ request })).status, 503)
  } finally { globalThis.fetch = originalFetch }
})
