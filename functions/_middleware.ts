// Edge Open Graph — crawlers never run the SPA's JS, so titles/descriptions/
// images are rewritten here based on host + path.
//
// Handles (single middleware — do NOT add a parallel _middleware.js, Pages
// only mounts one file per route and the other silently loses):
//   • tip./donate.           → humans 302 to Stripe, bots get a branded card
//   • live. /{city}/{MMDDYY} → per-show OG with the show flyer
//   • live. /shows/{id}      → calendar show previews in the venue's time zone
//   • songs./epk./join./etc. → per-destination title + description

import { SHOW_META } from './api/_shows'
import { calendarShowId, fetchPublicShows } from '../shared/publicShows'

interface Env {
  VITE_SHOW_FEED_URL?: string
}

const IDENTITIES = [
  { match: (h: string, p: string) => h.startsWith('songs.') || p.startsWith('/songs'),
    title: 'The Song List — Nick Rains',
    desc: '782 songs and counting. Find yours.' },
  { match: (h: string, p: string) => h.startsWith('epk.') || p.startsWith('/epk'),
    title: 'Nick Rains — Press Kit',
    desc: 'Bios, live video, track record, tech rider, booking.' },
  { match: (h: string, p: string) => h.startsWith('join.') || p.startsWith('/join'),
    title: 'Join The Club — Nick Rains',
    desc: 'You pick where he plays next. Enough people from one ZIP, and the tour routes through your area.' },
  { match: (h: string) => h.startsWith('tip.') || h.startsWith('donate.'),
    title: 'Tip the Band — Nick Rains',
    desc: 'Every dollar goes to the music.' },
  { match: (_h: string, p: string) => p.startsWith('/queue'),
    title: 'Live Queue — Nick Rains',
    desc: 'Tonight’s requests, live. Boosts float to the top.' },
  { match: (_h: string, p: string) => p.startsWith('/links') || p.startsWith('/linktree'),
    title: 'Nick Rains — Links',
    desc: 'The Club, tips, the song list, and everywhere else.' },
]

// Stripe tip link (also in src/data.ts — keep in sync)
const TIP_URL = 'https://donate.stripe.com/9AQaF25UW8P655C9AA'
const BOT_RE = /bot|crawler|spider|preview|facebookexternalhit|facebot|twitterbot|slackbot|whatsapp|telegram|discord|linkedin|pinterest|embedly|snapchat|vkshare|quora/i

function showOgImage(origin: string, meta: (typeof SHOW_META)[string] | undefined): string {
  const path = meta?.ogImage
    ? meta.ogImage.split('/').map((s) => encodeURIComponent(s)).join('/')
    : '/images/headshot.jpg'
  return `${origin}${path}`
}

function rewriteMeta(
  response: Response,
  { title, desc, image, pageUrl }: { title: string; desc: string; image?: string; pageUrl: string }
): Response {
  let rw = new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(title) } })
    .on('meta[name="description"]', { element(el) { el.setAttribute('content', desc) } })
    .on('meta[property="og:title"]', { element(el) { el.setAttribute('content', title) } })
    .on('meta[property="og:description"]', { element(el) { el.setAttribute('content', desc) } })
    .on('meta[property="og:url"]', { element(el) { el.setAttribute('content', pageUrl) } })
  if (image) {
    rw = rw
      .on('meta[property="og:image"]', { element(el) { el.setAttribute('content', image) } })
      .on('meta[name="twitter:image"]', { element(el) { el.setAttribute('content', image) } })
  }
  return rw.transform(response)
}

export const onRequest: PagesFunction<Env> = async (ctx) => {
  const url = new URL(ctx.request.url)

  // tip./donate. — humans go straight to Stripe (fast server redirect);
  // link scrapers get a branded card instead of Stripe's checkout title.
  if (url.hostname.startsWith('tip.') || url.hostname.startsWith('donate.')) {
    const ua = ctx.request.headers.get('user-agent') || ''
    if (!BOT_RE.test(ua)) {
      return Response.redirect(TIP_URL, 302)
    }
    const card = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Tip the Band — Nick Rains</title>
<meta name="description" content="Every dollar goes to the music.">
<meta property="og:title" content="Tip the Band — Nick Rains">
<meta property="og:description" content="Every dollar goes to the music.">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Nick Rains">
<meta property="og:url" content="https://${url.hostname}/">
<meta property="og:image" content="https://nickrainsmusic.com/og.jpg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://nickrainsmusic.com/og.jpg">
<meta http-equiv="refresh" content="0;url=${TIP_URL}">
</head><body></body></html>`
    return new Response(card, { headers: { 'content-type': 'text/html; charset=utf-8' } })
  }

  const response = await ctx.next()
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('text/html')) return response

  const origin = `${url.protocol}//${url.hostname}`

  if (url.hostname.startsWith('live.')) {
    // ── /{city}/{MMDDYY} — per-show OG with the show flyer
    const showId = url.pathname.replace(/^\//, '').replace(/\/$/, '')
    const bookingId = calendarShowId(showId)
    if (bookingId && BOT_RE.test(ctx.request.headers.get('user-agent') || '')) {
      // Link previews need the show details in HTML. Visitors get them in the poster.
      try {
        const shows = await fetchPublicShows(ctx.env.VITE_SHOW_FEED_URL || undefined, AbortSignal.timeout(3000))
        const show = shows.find(item => item.id === bookingId)
        if (show) {
          const when = new Intl.DateTimeFormat('en-US', {
            dateStyle: 'full', timeStyle: 'short', timeZone: show.timeZone,
          }).format(new Date(show.showAt))
          return rewriteMeta(response, {
            title: [show.title || show.venue, 'Nick Rains', show.city].filter(Boolean).join(' · '),
            desc: [when, show.venue, show.ticketPrice].filter(Boolean).join(' · '),
            image: origin + '/og.jpg',
            pageUrl: origin + '/shows/' + bookingId,
          })
        }
      } catch { /* Use the artist card while the public feed is unavailable. */ }
      return rewriteMeta(response, {
        title: 'Nick Rains Live',
        desc: 'Live shows from Nick Rains.',
        image: origin + '/og.jpg',
        pageUrl: origin + '/shows/' + bookingId,
      })
    }
    const meta = SHOW_META[showId]
    if (meta) {
      const title = `Nick Rains — Live in ${meta.city.split(',')[0]}`
      const desc = `${meta.date} · ${meta.venue} · Get your tickets.`
      return rewriteMeta(response, {
        title, desc,
        image: showOgImage(origin, meta),
        pageUrl: url.href,
      })
    }
    return response
  }

  // ── Per-destination identities (songs./epk./join./queue/links) ──
  const id = IDENTITIES.find((i) => i.match(url.hostname, url.pathname))
  if (!id) return response
  const canonical = `https://${url.hostname}${url.pathname === '/' ? '/' : url.pathname}`
  return rewriteMeta(response, { title: id.title, desc: id.desc, pageUrl: canonical })
}
