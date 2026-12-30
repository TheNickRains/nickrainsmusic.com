export interface CalendarShow {
  id: string
  title: string
  venue: string
  city: string
  region: string
  address: string
  country?: string
  postcode?: string
  date: string
  time: string
  showAt: string
  timeZone: string
  doors: string | null
  ticketPrice: string
  ticketUrl: string
  description: string
}

export const DEFAULT_SHOW_FEED_URL = 'https://gig-collective-api.thenickrains.workers.dev/calendar-publish/public'

export interface TourShow {
  id?: string
  type?: string
  address?: string
  ticketPrice?: string
  ticketUrl?: string
  venue: string
  city: string
  region: string
  showAt: string
  timeZone: string
  eventId: string | null
}

export function calendarShowId(path: string) {
  return /^\/?shows\/([a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})\/?$/i.exec(path)?.[1].toLowerCase()
}

async function fetchShows<T>(url: string, signal?: AbortSignal): Promise<T[]> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Show feed is unavailable')
  const data = await response.json() as { shows?: T[] } | null
  if (!Array.isArray(data?.shows)) throw new Error('Show feed returned an invalid response')
  return data.shows
}

export function fetchPublicShows(url = DEFAULT_SHOW_FEED_URL, signal?: AbortSignal) {
  return fetchShows<CalendarShow>(url, signal)
}

export function fetchTourShows(feedUrl = DEFAULT_SHOW_FEED_URL, signal?: AbortSignal) {
  return fetchShows<TourShow>(new URL('/calendar-publish/tour', feedUrl).href, signal)
}
