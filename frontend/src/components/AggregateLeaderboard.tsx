import React, { useEffect, useState } from 'react'
import type { AggregateLeaderboardResponse, AggregatePeriod } from '../lib/api'
import { loadAggregateLeaderboard } from '../lib/api'
import { fmtSeconds } from '../lib/format'

// All dates are YYYY-MM-DD in UTC, matching the server's daily boundary
const todayUTC = () => new Date().toISOString().slice(0, 10)

function shiftDay(iso: string, delta: number): string {
    const d = new Date(`${iso}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + delta)
    return d.toISOString().slice(0, 10)
}

function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions): string {
    return new Intl.DateTimeFormat(undefined, { ...opts, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
}

export function periodLabel(period: AggregatePeriod, start: string, end: string): string {
    if (period === 'monthly') return fmtDate(start, { month: 'long', year: 'numeric' })
    return `${fmtDate(start, { month: 'short', day: 'numeric' })} – ${fmtDate(end, { month: 'short', day: 'numeric', year: 'numeric' })}`
}

const SKELETON_ROWS = ['a', 'b', 'c']

export function AggregateLeaderboard({ period, limit = 25 }: { readonly period: AggregatePeriod; readonly limit?: number }) {
    // undefined anchor = current period (server uses today)
    const [anchor, setAnchor] = useState<string | undefined>(undefined)
    const [data, setData] = useState<AggregateLeaderboardResponse | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    // bumped by Retry so a failed request can be re-run for the same anchor
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        let cancelled = false
        setLoading(true)
        setError(null)
        loadAggregateLeaderboard({ period, date: anchor, limit })
            .then((d) => { if (!cancelled) setData(d) })
            .catch((e) => { if (!cancelled) setError(e?.detail || e?.message || 'Failed to load leaderboard') })
            .finally(() => { if (!cancelled) setLoading(false) })
        return () => { cancelled = true }
    }, [period, anchor, limit, attempt])

    const noun = period === 'weekly' ? 'week' : 'month'
    const isCurrent = !data || data.end >= todayUTC()
    const leaders = data?.leaders ?? []

    return (
        <div className="leaderboard agg-leaderboard" aria-live="polite" {...(loading ? { 'aria-busy': 'true' } : {})}>
            <div className="agg-nav">
                <button
                    type="button"
                    className="agg-arrow"
                    aria-label={`Previous ${noun}`}
                    disabled={!data || loading}
                    onClick={() => data && setAnchor(shiftDay(data.start, -1))}
                >‹</button>
                <h2 className="agg-title">
                    {data ? periodLabel(period, data.start, data.end) : ' '}
                    {data && isCurrent && <span className="agg-current">so far</span>}
                </h2>
                <button
                    type="button"
                    className="agg-arrow"
                    aria-label={`Next ${noun}`}
                    disabled={!data || loading || isCurrent}
                    onClick={() => data && setAnchor(shiftDay(data.end, 1))}
                >›</button>
            </div>

            {error && (
                <div className="error agg-error" role="alert">
                    <span>{error}</span>
                    <button type="button" className="agg-retry" onClick={() => setAttempt((n) => n + 1)}>Retry</button>
                </div>
            )}

            {!error && !loading && leaders.length === 0 && (
                <div className="agg-empty">No completions this {noun} yet.</div>
            )}

            {!error && (loading || leaders.length > 0) && (
                <div className="lb-wrap">
                    <table className="lb-table" role="table">
                        <thead>
                            <tr>
                                <th scope="col">#</th>
                                <th scope="col">Player</th>
                                <th scope="col" title="Days completed">Days</th>
                                <th scope="col" title="Average effective time (bonus for extra sets found)">Avg</th>
                                <th scope="col" title="Fastest single day">Best</th>
                                <th scope="col" className="col-sets" title="Total sets found">Sets</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? SKELETON_ROWS.map((k) => (
                                <tr key={k} className="lb-skel-row" aria-hidden="true">
                                    <td><div className="sk sk-num" /></td>
                                    <td><div className="sk sk-name" /></td>
                                    <td><div className="sk sk-num" /></td>
                                    <td><div className="sk sk-time" /></td>
                                    <td><div className="sk sk-time" /></td>
                                    <td className="col-sets"><div className="sk sk-num" /></td>
                                </tr>
                            )) : leaders.map((l, i) => (
                                <tr key={l.username}>
                                    <td>{i + 1}</td>
                                    <td>{l.username}</td>
                                    <td>{l.days_played}</td>
                                    <td>{fmtSeconds(l.avg_effective)}</td>
                                    <td>{fmtSeconds(l.best)}</td>
                                    <td className="col-sets">{l.total_sets}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    )
}

export default AggregateLeaderboard
