// Format a duration in seconds as mm:ss. Fractional seconds are rounded.
export function fmtSeconds(secs?: number | null): string {
    if (secs == null || !Number.isFinite(secs)) return '—'
    const total = Math.max(0, Math.round(secs))
    const m = Math.floor(total / 60).toString().padStart(2, '0')
    const s = (total % 60).toString().padStart(2, '0')
    return `${m}:${s}`
}
