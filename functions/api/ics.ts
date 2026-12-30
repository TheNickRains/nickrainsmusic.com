// The subscription variant is an inline, refreshable calendar for one show.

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

function calendarResponse(lines: string[], filename: string, subscribed: boolean) {
  return new Response(lines.map(foldLine).join('\r\n') + '\r\n', {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': subscribed ? 'inline' : 'attachment; filename="' + filename + '"',
      'cache-control': 'no-cache',
    },
  })
}

function calendarHeader(name: string) {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Nick Rains//Live//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:' + calendarText(name),
  ]
}

function showCalendar(show: { id: string; showAt: string; name: string; location: string; url: string; details?: string }, subscribed: boolean) {
  const name = 'Nick Rains — ' + show.name
  const summary = calendarText(name)
  const lines = [
    ...calendarHeader(name),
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
  return calendarResponse(lines, 'nick-rains-' + show.id + '.ics', subscribed)
}

function removedShow(subscribed: boolean) {
  if (!subscribed) return new Response('Show no longer listed', { status: 404 })
  // An empty subscription clears its previous event on refresh. A VTIMEZONE keeps
  // the file valid under RFC 5545, which requires at least one calendar component.
  return calendarResponse([
    ...calendarHeader('Nick Rains — Show no longer listed'),
    'BEGIN:VTIMEZONE', 'TZID:UTC', 'BEGIN:STANDARD', 'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0000', 'TZOFFSETTO:+0000', 'END:STANDARD', 'END:VTIMEZONE', 'END:VCALENDAR',
  ], '', true)
}

function originalShowCalendar(show: CalendarShow, subscribed: boolean) {
  return showCalendar({
    id: show.id, showAt: show.showAt, name: show.title || show.venue,
    location: [show.venue, show.address, show.city, [show.region, show.postcode].filter(Boolean).join(' '), show.country].filter(Boolean).join(', '),
    url: 'https://live.nickrainsmusic.com/shows/' + show.id,
    details: [show.doors && 'Doors ' + show.doors + ' (' + show.timeZone + ')', show.ticketPrice, show.description].filter(Boolean).join('\n'),
  }, subscribed)
}

export async function onRequestGet({ request, env }: { request: Request; env?: { VITE_SHOW_FEED_URL?: string } }) {
  const url = new URL(request.url)
  const subscribed = url.searchParams.get('subscribe') === '1'
  if (url.searchParams.has('tour')) {
    const id = calendarShowId('shows/' + url.searchParams.get('tour'))
    if (!id) return new Response('Unknown show', { status: 404 })
    try {
      const shows = await fetchTourShows(env?.VITE_SHOW_FEED_URL || undefined, request.signal)
      const show = shows.find(item => item.id === id)
      if (!show) return removedShow(subscribed)
      return showCalendar({
        id, showAt: show.showAt, name: show.venue,
        location: [show.venue, show.address, show.city, show.region].filter(Boolean).join(', '),
        url: show.type === 'original' ? 'https://live.nickrainsmusic.com/shows/' + id : 'https://nickrainsmusic.com/#tour',
        details: show.ticketPrice,
      }, subscribed)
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
      return show ? originalShowCalendar(show, subscribed) : removedShow(subscribed)
    } catch {
      return new Response('Show details are temporarily unavailable', { status: 503 })
    }
  }
  const meta = Object.hasOwn(SHOW_META, showId) ? SHOW_META[showId] : undefined
  if (!meta) return new Response('not found', { status: 404 })

  return showCalendar({
    id: showId.replaceAll('/', '-'), showAt: meta.showAt, name: meta.venue,
    location: [meta.venue, meta.address].join(', '), url: 'https://live.nickrainsmusic.com/' + showId,
    details: meta.time,
  }, subscribed)
}

export async function onRequestHead(context: Parameters<typeof onRequestGet>[0]) {
  const response = await onRequestGet(context)
  return new Response(null, { status: response.status, headers: response.headers })
}
