/** Dates as the console shows them, kept on one line. Every formatter takes an ISO string and never throws. */

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date
}

const oneLine = (text: string | undefined) => text?.replace(/ /g, '\u00a0')

/** '15 Dec 2026' */
export function formatDay(iso: string | null | undefined, missing = ''): string {
  return (
    oneLine(parse(iso)?.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })) ?? missing
  )
}

/** '11:50' */
export function formatTime(iso: string | null | undefined, missing = ''): string {
  return parse(iso)?.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) ?? missing
}

/** '15 Dec, 11:50' */
export function formatDateTime(iso: string | null | undefined, missing = ''): string {
  return (
    oneLine(
      parse(iso)?.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    ) ?? missing
  )
}
