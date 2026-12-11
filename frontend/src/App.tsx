import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Board } from './components/Board'
import { ToastProvider, useToasts } from './lib/errors'
import { useGame } from './lib/game'
// Lazy import heavy/optional panels to reduce initial JS
const LeaderboardPanelLazy = React.lazy(() => import('./components/LeaderboardPanel').then(m => ({ default: m.LeaderboardPanel })))
const LazyLeaderboard = React.lazy(() => import('./components/Leaderboard').then(m => ({ default: m.Leaderboard })))
const LazyTutorial = React.lazy(() => import('./components/Tutorial').then(m => ({ default: m.Tutorial })))
const LazyTutorialModal = React.lazy(() => import('./components/Tutorial').then(m => ({ default: m.TutorialModal })))
import { loadStatus } from './lib/api'
import { MenuTab } from './components/MenuTab'
import { FoundSetsGallery } from './components/FoundSetsGallery'
import { Footer } from './components/Footer'
import { haptic } from './lib/haptics'
import { fmtSeconds } from './lib/format'
import { markTutorialDone, shouldAutoShowTutorial } from './lib/tutorial'
// import type { Card } from './lib/api'

const SKELETON_KEYS: readonly string[] = Array.from({ length: 12 }, (_, i) => `s-${i}`)
// CardView moved to components/Card

// Set previews temporarily removed; can be re-enabled later.

function InnerApp() {
    const { board, load, selected, toggleSelect, submitSelected, start, startAt, cleared, complete, sessionId, foundSets } = useGame()
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [username, setUsername] = useState(() => {
        try {
            const v = localStorage.getItem('ds_last_username')
            if (v) return v
            const snap = localStorage.getItem('ds_session_v1')
            if (snap) {
                const parsed = JSON.parse(snap)
                if (parsed?.username && typeof parsed.username === 'string') {
                    return String(parsed.username)
                }
            }
        } catch { /* ignore */ }
        return ''
    })
    const [elapsed, setElapsed] = useState(0)
    const toasts = useToasts()
    const [completedToday, setCompletedToday] = useState<boolean | null>(null)
    const [completedDetail, setCompletedDetail] = useState<{ seconds?: number; placement?: number; completed_at?: string | null } | null>(null)
    const completedFmt = useMemo(() => {
        const iso = completedDetail?.completed_at
        if (!iso) return null
        // Defensive parsing: if the string lacks timezone info, assume UTC
        const hasTZ = /([zZ]|[+-]\d{2}:?\d{2})$/.test(iso)
        const dt = new Date(hasTZ ? iso : iso + 'Z')
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
        const dtf = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', timeZone })
        const local = dtf.format(dt)
        // Short timezone via formatToParts for locale-safe extraction
        const tzParts = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', timeZoneName: 'short', timeZone }).formatToParts(dt)
        const tz = tzParts.find(p => p.type === 'timeZoneName')?.value || timeZone
        const uh = String(dt.getUTCHours()).padStart(2, '0')
        const um = String(dt.getUTCMinutes()).padStart(2, '0')
        const utc = `${uh}:${um} UTC`
        return { local, tz, utc }
    }, [completedDetail?.completed_at])
    // Set previews temporarily removed

    // First-visit tutorial: expanded inline for first-timers, a link otherwise
    const [tutorialExpanded, setTutorialExpanded] = useState(shouldAutoShowTutorial)
    const [helpOpen, setHelpOpen] = useState(false)
    const dismissTutorial = () => {
        markTutorialDone()
        setTutorialExpanded(false)
    }

    const todayLabel = useMemo(() => new Date().toLocaleDateString(undefined, {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    }), [])

    // Initial load: attempt restore only; do not fetch daily board until started
    // Use a ref to avoid re-running when the load callback identity changes.
    const loadRef = useRef(load)
    useEffect(() => { loadRef.current = load }, [load])
    useEffect(() => {
        let alive = true
        loadRef.current()
            .catch((e) => { if (alive) setError(String(e)) })
            .finally(() => { if (alive) setLoading(false) })
        return () => { alive = false }
    }, [])

    // Load completion status
    useEffect(() => {
        let alive = true
        loadStatus()
            .then((status) => {
                if (!alive) return
                setCompletedToday(!!status.completed)
                if (status.completed) {
                    markTutorialDone()
                    setCompletedDetail({ seconds: status.seconds, placement: status.placement, completed_at: status.completed_at })
                }
            })
            .catch(() => { if (alive) setCompletedToday(false) })
        return () => { alive = false }
    }, [])

    useEffect(() => {
        if (selected.length === 3) {
            submitSelected().then((res: any) => {
                if (res?.ok) {
                    haptic.success()
                    toasts.add({ severity: 'success', message: 'Great! Valid set found!' })
                } else if (res?.userFriendly) {
                    // mild info feedback; no haptic to avoid noise
                    toasts.add({ severity: 'info', message: res.data.detail })
                } else {
                    haptic.error()
                    toasts.add({ severity: 'error', message: 'Server error submitting set' })
                }
            })
        }
    }, [selected, submitSelected, toasts])

    // Leaderboard gating
    const [lbOpen, setLbOpen] = useState(false)
    const canViewLeaderboard = completedToday || complete
    const onOpenLeaderboard = () => {
        if (canViewLeaderboard) setLbOpen((v) => !v)
        else toasts.add({ severity: 'info', message: 'Complete today’s Daily Set to view the leaderboard.' })
    }

    const onStart = async () => {
        // Starting a game counts as dismissing the tutorial; "?" can replay it
        markTutorialDone()
        setTutorialExpanded(false)
        try {
            const res = await start(username)
            toasts.add({ severity: 'success', message: `Welcome, ${res.name}! Game session started.` })
        } catch (e: any) {
            toasts.add({ severity: 'error', message: e?.message || 'Failed to start session' })
        }
    }

    useEffect(() => {
        if (!startAt) {
            setElapsed(0)
            return
        }
        let rafId: number | null = null
        let lastShown = -1
        const loop = () => {
            if (!startAt) return
            const secs = Math.max(0, Math.floor((Date.now() - startAt) / 1000))
            if (secs !== lastShown) {
                setElapsed(secs)
                lastShown = secs
            }
            if (!complete) rafId = requestAnimationFrame(loop)
        }
        loop()
        return () => { if (rafId != null) cancelAnimationFrame(rafId) }
    }, [startAt, complete])

    return (
        <div className="container">
            <MenuTab onOpenLeaderboard={onOpenLeaderboard} onOpenHelp={() => setHelpOpen(true)} />
            {helpOpen ? (
                <Suspense fallback={null}>
                    <LazyTutorialModal onClose={() => setHelpOpen(false)} />
                </Suspense>
            ) : null}
            {lbOpen ? (
                <Suspense fallback={null}>
                    <LeaderboardPanelLazy open={lbOpen} onClose={() => setLbOpen(false)} />
                </Suspense>
            ) : null}
            <div className="controls">
                {startAt ? (
                    <span id="timer" className="timer">{fmtSeconds(elapsed)}</span>
                ) : null}
            </div>

            {/* Landing overlay: shown when page first loads and no active session */}
            {!sessionId && !startAt && (
                <div className="overlay">
                    <div className="overlay-card" role="dialog" aria-labelledby="overlay-title">
                        <div id="overlay-title" className="overlay-title">
                            <span className="overlay-name">Daily Set</span>
                            <span className="overlay-date">{todayLabel}</span>
                        </div>
                        {completedToday ? (
                            <div className="completed-summary">
                                <p className="overlay-hint">You’ve already completed today’s game. Come back tomorrow!</p>
                                <div className="completed-stats">
                                    <div>
                                        <strong>Your time:</strong> {fmtSeconds(completedDetail?.seconds)}
                                    </div>
                                    <div>
                                        <strong>Placement:</strong>{' '}
                                        {completedDetail?.placement != null ? `#${completedDetail.placement}` : '—'}
                                    </div>
                                    <div>
                                        <strong>Completed at:</strong>{' '}
                                        {completedFmt ? (
                                            <span title={`UTC: ${completedFmt.utc}`}>
                                                {completedFmt.local} <span className="tz">{completedFmt.tz}</span>
                                            </span>
                                        ) : '—'}
                                    </div>
                                </div>

                                {/* Set previews removed for now */}

                                <div className="overlay-leaderboard">
                                    <Suspense fallback={null}>
                                        <LazyLeaderboard limit={10} realtime={false} />
                                    </Suspense>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="overlay-row">
                                    <input
                                        className="overlay-input"
                                        placeholder="Enter name (optional)"
                                        value={username}
                                        maxLength={12}
                                        onChange={(e) => {
                                            const raw = e.target.value
                                            // Allow only letters, numbers, underscore, hyphen; truncate to 12
                                            const sanitized = raw.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 12)
                                            setUsername(sanitized)
                                        }}
                                        onKeyDown={(e) => { if (e.key === 'Enter') onStart() }}
                                        autoFocus
                                    />
                                    <button className="overlay-btn" onClick={onStart}>Start Game</button>
                                </div>
                                <p className="overlay-hint">Your game will resume if you reload this page.</p>
                                {tutorialExpanded ? (
                                    <Suspense fallback={null}>
                                        <LazyTutorial variant="inline" onDone={dismissTutorial} />
                                    </Suspense>
                                ) : (
                                    <button type="button" className="tutorial-link tutorial-open" onClick={() => setTutorialExpanded(true)}>
                                        How to spot a Set
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                </div>
            )}

            {loading && (
                <div id="board" className="board">
                    {SKELETON_KEYS.map((k) => (
                        <div key={k} className="card skeleton">
                            <div className="skeleton-content">
                                <div className="skeleton-symbols">
                                    <div className="skeleton-symbol" />
                                    <div className="skeleton-symbol" />
                                    <div className="skeleton-symbol" />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {!loading && !error && board && startAt && !complete && (
                <Board
                    board={board}
                    selected={selected}
                    onSelect={toggleSelect}
                    cleared={cleared}
                    preStart={!startAt}
                    gameOver={complete}
                />
            )}

            {error && <div className="error">Error: {error}</div>}

            {complete && (
                <div className="gameover">
                    <div><strong>All sets found.</strong> Nice work!</div>
                    {foundSets?.length ? (
                        <>
                            <div className="found-title">Sets found ({foundSets.length}):</div>
                            <FoundSetsGallery sets={foundSets} />
                        </>
                    ) : null}
                </div>
            )}
        </div>
    )
}

export default function App() {
    return (
        <ToastProvider>
            <InnerApp />
            <Footer />
        </ToastProvider>
    )
}
