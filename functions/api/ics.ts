// GET /api/ics?show=knoxville/090526
// Returns a .ics calendar file — serves with correct content-type so iOS
// Calendar.app intercepts it (blob-URL downloads are ignored by iOS Safari).

import { SHOW_META } from './_shows'
import { calendarShowId, fetchPublicShows, fetchTourShows, type CalendarShow } from '../../shared/publicShows'

function calendarText(value: string) {
  return value.replaceAll('\\', '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/\p{Cc}/gu, ' ').replace(/[,;]/g, '\\$&')
}

function utcStamp(date: Date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

// iCalendar content lines fold at 75 UTF-8 octets, counting the continuation space.
function foldLine(line: string) {
  const encoder = new TextEncoder()
  let octets = 0
  let folded = ''
  for (const char of line) {
    const size = encoder.encode(char).length
    if (octets + size > 75) {
      folded += '\r\n '
      octets = 1
    }
    folded += char
    octets += size
  }
  return folded
}

function calendarDownload(ics: string, filename: string) {
  return new Response(ics, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': 'attachment; filename="' + filename + '"',
    },
  })
}

function showCalendar(show: { id: string; showAt: string; name: string; location: string; url: string; details?: string }) {
  const summary = calendarText('Nick Rains — ' + show.name)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Nick Rains//Live//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    'UID:' + show.id + '@live.nickrainsmusic.com',
    'DTSTAMP:' + utcStamp(new Date()),
    'DTSTART:' + utcStamp(new Date(show.showAt)),
    'SUMMARY:' + summary,
    'LOCATION:' + calendarText(show.location),
    ...(show.details ? ['DESCRIPTION:' + calendarText(show.details)] : []),
    'URL:' + show.url,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-P1D',
    'DESCRIPTION:' + summary,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return calendarDownload(lines.map(foldLine).join('\r\n') + '\r\n', 'nick-rains-' + show.id + '.ics')
}

function originalShowCalendar(show: CalendarShow) {
  return showCalendar({
    id: show.id, showAt: show.showAt, name: show.title || show.venue,
    location: [show.venue, show.address, show.city, [show.region, show.postcode].filter(Boolean).join(' '), show.country].filter(Boolean).join(', '),
    url: 'https://live.nickrainsmusic.com/shows/' + show.id,
    details: [show.doors && 'Doors ' + show.doors + ' (' + show.timeZone + ')', show.ticketPrice, show.description].filter(Boolean).join('\n'),
  })
}

export async function onRequestGet({ request, env }: { request: Request; env?: { VITE_SHOW_FEED_URL?: string } }) {
  const url = new URL(request.url)
  if (url.searchParams.has('tour')) {
    const id = calendarShowId('shows/' + url.searchParams.get('tour'))
    if (!id) return new Response('Unknown show', { status: 404 })
    try {
      const shows = await fetchTourShows(env?.VITE_SHOW_FEED_URL || undefined, request.signal)
      const show = shows.find(item => item.id === id)
      if (!show) return new Response('Show no longer listed', { status: 404 })
      return showCalendar({
        id, showAt: show.showAt, name: show.venue,
        location: [show.venue, show.address, show.city, show.region].filter(Boolean).join(', '),
        url: show.type === 'original' ? 'https://live.nickrainsmusic.com/shows/' + id : 'https://nickrainsmusic.com/#tour',
        details: show.ticketPrice,
      })
    } catch {
      return new Response('Show details are temporarily unavailable', { status: 503 })
    }
  }
  const showId = url.searchParams.get('show') || ''
  const id = calendarShowId(showId)
  if (id) {
    try {
      const shows = await fetchPublicShows(env?.VITE_SHOW_FEED_URL || undefined, request.signal)
      const show = shows.find(item => item.id === id)
      return show ? originalShowCalendar(show) : new Response('Show no longer listed', { status: 404 })
    } catch {
      return new Response('Show details are temporarily unavailable', { status: 503 })
    }
  }
  const meta = Object.hasOwn(SHOW_META, showId) ? SHOW_META[showId] : undefined
  if (!meta) return new Response('not found', { status: 404 })

  const dt = meta.showAt.slice(0, 10).replace(/-/g, '')
  const uid = `nick-rains-${dt}-${crypto.randomUUID()}@nickrainsmusic.com`
  const city = meta.city.split(',')[0].trim()

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Nick Rains//Live//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTART;TZID=America/Chicago:${dt}T190000`,
    `DTEND;TZID=America/Chicago:${dt}T210000`,
    `SUMMARY:Nick Rains — Live in ${city}`,
    `LOCATION:${meta.venue}, ${meta.address}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-P1D',
    `DESCRIPTION:Nick Rains tonight — ${meta.venue}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')

  return calendarDownload(ics, 'nick-rains-' + dt + '.ics')
}
