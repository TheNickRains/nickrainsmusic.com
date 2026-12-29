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

export function calendarShowId(path: string) {
  return /^\/?shows\/([a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})\/?$/i.exec(path)?.[1].toLowerCase()
}

export async function fetchPublicShows(url = DEFAULT_SHOW_FEED_URL, signal?: AbortSignal): Promise<CalendarShow[]> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Show feed is unavailable')
  const data = await response.json() as { shows?: CalendarShow[] } | null
  if (!Array.isArray(data?.shows)) throw new Error('Show feed returned an invalid response')
  return data.shows
}
