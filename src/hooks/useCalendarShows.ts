import { useEffect, useState } from 'react'
import { fetchPublicShows, type CalendarShow } from '../../shared/publicShows'

export function useCalendarShows() {
  const [data, setData] = useState<{ shows: CalendarShow[]; loading: boolean; failed: boolean }>({
    shows: [], loading: true, failed: false,
  })
  useEffect(() => {
    const controller = new AbortController()
    fetchPublicShows(import.meta.env.VITE_SHOW_FEED_URL || undefined, controller.signal)
      .then(shows => {
        if (!controller.signal.aborted) setData({ shows, loading: false, failed: false })
      })
      .catch(() => {
        if (!controller.signal.aborted) setData({ shows: [], loading: false, failed: true })
      })
    return () => controller.abort()
  }, [])
  return data
}
