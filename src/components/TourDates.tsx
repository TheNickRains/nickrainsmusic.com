import { useEffect, useState } from 'react'
import { calendarShowId, fetchTourShows, type TourShow } from '../../shared/publicShows'
import CalendarOptions from './CalendarOptions'

const primaryAction = 'inline-flex items-center justify-center border border-current rounded-full px-4 py-2 font-bold'
const secondaryAction = 'inline-flex items-center py-2 underline underline-offset-4'

function ticketLink(show: TourShow) {
  if (!show.ticketUrl || show.type === 'cover' || show.type === 'busking' ||
      /^(?:free\b|no cover\b|\$?0+(?:\.0+)?(?:\s*USD)?$)/i.test((show.ticketPrice || '').trim())) return null
  try {
    const url = new URL(show.ticketUrl)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null
  } catch { return null }
}

export default function TourDates({ limit }: { limit: number }) {
  const [shows, setShows] = useState<TourShow[]>()
  const [failed, setFailed] = useState(false)
  const [all, setAll] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 12000)
    let active = true
    fetchTourShows(import.meta.env.VITE_SHOW_FEED_URL || undefined, controller.signal).then(shows => {
      if (active) setShows(shows)
    }).catch(() => { if (active) setFailed(true) })
      .finally(() => window.clearTimeout(timeout))
    return () => {
      active = false
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [retry])

  if (failed) return <p className="text-center" role="status">Tour dates are temporarily unavailable.{' '}
    <button className="underline" onClick={() => { setFailed(false); setRetry(n => n + 1) }}>Try again</button>
  </p>
  if (!shows) return <p className="text-center" role="status">Loading dates…</p>
  if (!shows.length) return <p className="text-center">No upcoming dates announced.</p>
  return <>
    <ul className="divide-y divide-current/20 border-y border-current/20">
      {(all ? shows : shows.slice(0, limit)).map(show => {
        const at = new Date(show.showAt)
        const zone = { timeZone: show.timeZone }
        const date = at.toLocaleDateString('en-US', { ...zone, month:'short', day:'numeric', weekday:'short' })
        const time = at.toLocaleTimeString('en-US', { ...zone, hour:'numeric', minute:'2-digit', timeZoneName:'short' })
        const city = [show.city, show.region].filter(Boolean).join(', ')
        const published = show.eventId && /^\d{1,30}$/.test(show.eventId)
        const id = calendarShowId('shows/' + show.id)
        const tickets = ticketLink(show)
        const detail = `${show.venue} on ${date}, ${time}`
        const map = 'https://www.google.com/maps/search/?api=1&query=' +
          encodeURIComponent([show.venue, show.address, city].filter(Boolean).join(', '))
        return <li key={id || JSON.stringify([show.showAt,show.venue,city])}
          className="grid grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[10rem_1fr_auto] gap-x-4 gap-y-2 items-center py-5">
          <time dateTime={show.showAt} className="font-mono text-[11px] sm:text-xs leading-5">
            <span className="block font-bold uppercase">{date}</span>
            <span className="opacity-80">{at.toLocaleDateString('en-US', { ...zone, year:'numeric' })}</span>
          </time>
          <div>
            <p className="font-bold text-lg leading-tight"><a href={map} target="_blank" rel="noopener noreferrer"
              aria-label={`Map for ${show.venue}, ${city}`} className="hover:underline underline-offset-4">{show.venue}</a></p>
            <p className="text-sm mt-1">{city} · {time}</p>
          </div>
          <div className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono sm:col-span-1 sm:flex-col sm:items-end">
            {tickets && <a className={primaryAction} href={tickets} target="_blank" rel="noopener noreferrer"
              aria-label={`Get tickets for ${detail}`}>Get tickets</a>}
            {id && <CalendarOptions className={tickets ? secondaryAction : primaryAction} label={`Add ${detail} to calendar`}
              event={{ showPath: 'shows/' + id, title: 'Nick Rains — ' + show.venue,
                location: [show.venue, show.address, city].filter(Boolean).join(', '),
                showAt: show.showAt, timeZone: show.timeZone,
                detailsUrl: show.type === 'original' ? 'https://live.nickrainsmusic.com/shows/' + id : 'https://nickrainsmusic.com/#tour' }} />}
            {published && <a className={secondaryAction} href={'https://www.bandsintown.com/e/' + show.eventId + '?trigger=rsvp_going'}
              target="_blank" rel="noopener noreferrer" aria-label={`RSVP on Bandsintown for ${detail}`}>RSVP on Bandsintown ↗</a>}
          </div>
        </li>
      })}
    </ul>
    {shows.length > limit && <div className="text-center mt-6">
      <button className="font-mono uppercase tracking-wider text-xs py-3 px-5 border border-current/50 rounded-full"
        aria-expanded={all} onClick={() => setAll(!all)}>
        {all ? 'Show fewer dates' : 'Show all dates'}
      </button>
    </div>}
  </>
}
