import { useId, useRef, type ReactNode } from 'react'
import { calendarShowId } from '../../shared/publicShows'

interface CalendarEvent {
  showPath: string
  title: string
  location: string
  showAt: string
  timeZone?: string
  detailsUrl: string
}

export function calendarAppLinks(event: CalendarEvent) {
  const start = new Date(event.showAt).toISOString().replace(/\.\d{3}Z$/, 'Z')
  const stamp = start.replace(/[-:]/g, '')
  const id = calendarShowId(event.showPath)
  const feed = new URL('webcal://nickrainsmusic.com/api/ics')
  feed.searchParams.set(id ? 'tour' : 'show', id || event.showPath)
  feed.searchParams.set('subscribe', '1')

  const google = new URL('https://calendar.google.com/calendar/r/eventedit')
  // A booking supplies a start time only. Google requires both ends of its range.
  google.search = new URLSearchParams({
    action: 'TEMPLATE', text: event.title, dates: stamp + '/' + stamp,
    location: event.location, details: event.detailsUrl,
  }).toString()
  if (event.timeZone) {
    google.searchParams.set('ctz', event.timeZone)
    google.searchParams.set('stz', event.timeZone)
    google.searchParams.set('etz', event.timeZone)
  }
  const outlook = new URL('https://outlook.live.com/calendar/0/deeplink/compose')
  outlook.search = new URLSearchParams({
    path: '/calendar/action/compose', rru: 'addevent', subject: event.title,
    startdt: start, location: event.location, body: event.detailsUrl,
  }).toString()
  return { apple: feed.href, google: google.href, outlook: outlook.href }
}

export default function CalendarOptions({ event, label, className, children }: {
  event: CalendarEvent
  label: string
  className: string
  children?: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const links = calendarAppLinks(event)
  const choice = 'block rounded-lg border border-ink/30 px-4 py-3 text-left hover:bg-ink/5 focus-visible:outline-orange'
  return <>
    <button type="button" className={className} aria-label={label} aria-haspopup="dialog"
      onClick={() => dialog.current?.showModal()}>{children || 'Add to calendar'}</button>
    <dialog ref={dialog} aria-labelledby={heading}
      className="fixed inset-0 m-auto w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-ink/20 bg-paper p-5 text-ink shadow-xl backdrop:bg-black/55"
      onClick={e => { if (e.target === dialog.current) {
        const bounds = e.currentTarget.getBoundingClientRect()
        if (e.clientX < bounds.left || e.clientX > bounds.right || e.clientY < bounds.top || e.clientY > bounds.bottom) dialog.current?.close()
      } }}>
      <div className="mb-4 flex items-start justify-between gap-3 text-left">
        <div><h2 id={heading} className="font-sans text-xl font-bold">Add to calendar</h2>
          <p className="mt-1 font-sans text-sm">{event.title}</p></div>
        <button type="button" aria-label="Close" className="rounded-full px-2 text-2xl leading-7"
          onClick={() => dialog.current?.close()}>×</button>
      </div>
      <div className="grid gap-2 font-sans text-sm font-semibold" onClick={() => dialog.current?.close()}>
        <a className={choice} href={links.apple}>Subscribe in Apple Calendar</a>
        <a className={choice} href={links.google} target="_blank" rel="noopener noreferrer">Google Calendar</a>
        <a className={choice} href={links.outlook} target="_blank" rel="noopener noreferrer">Outlook Calendar</a>
      </div>
    </dialog>
  </>
}
