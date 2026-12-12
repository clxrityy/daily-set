import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { Card } from '../lib/api'
import { MiniCard } from './FoundSetsGallery'

// Card tuple: [shape, color, shading, number]
const FEATURES = ['Number', 'Shape', 'Color', 'Shading'] as const
type Feature = typeof FEATURES[number]

const SHAPE_NAMES = ['circle', 'diamond', 'rectangle']
const COLOR_NAMES = ['red', 'green', 'purple']
const SHADING_NAMES = ['solid', 'striped', 'outline']

function featureLabel(card: Card, feature: Feature): string {
    const [shape, color, shading, count] = card
    switch (feature) {
        case 'Number': return String(count)
        case 'Shape': return SHAPE_NAMES[shape] ?? '?'
        case 'Color': return COLOR_NAMES[color] ?? '?'
        case 'Shading': return SHADING_NAMES[shading] ?? '?'
    }
}

// A valid set: same shape, everything else different
const SET_EXAMPLE: Card[] = [[0, 0, 0, 1], [0, 1, 1, 2], [0, 2, 2, 3]]
// Not a set: two circles and a diamond
const NOT_A_SET: Card[] = [[0, 0, 0, 1], [0, 1, 1, 2], [1, 2, 2, 3]]

type Step = {
    readonly title: string
    readonly caption: string
    readonly cards: Card[]
    readonly feature?: Feature
    readonly verdict: string
    readonly ok: boolean
    readonly oddIndex?: number
}

const STEPS: readonly Step[] = [
    {
        title: 'What is a Set?',
        caption: 'Three cards where each feature is either all the same or all different.',
        cards: SET_EXAMPLE,
        verdict: 'Set',
        ok: true,
    },
    { title: 'Number', caption: 'One, two, three symbols: all different.', cards: SET_EXAMPLE, feature: 'Number', verdict: 'All different', ok: true },
    { title: 'Shape', caption: 'Every card is a circle: all the same.', cards: SET_EXAMPLE, feature: 'Shape', verdict: 'All same', ok: true },
    { title: 'Color', caption: 'Red, green, purple: all different.', cards: SET_EXAMPLE, feature: 'Color', verdict: 'All different', ok: true },
    { title: 'Shading', caption: 'Solid, striped, outline: all different.', cards: SET_EXAMPLE, feature: 'Shading', verdict: 'All different', ok: true },
    {
        title: 'Not a Set',
        caption: 'Two circles and a diamond: two the same and one different breaks the rule.',
        cards: NOT_A_SET,
        feature: 'Shape',
        verdict: 'Not a Set',
        ok: false,
        oddIndex: 2,
    },
    {
        title: 'Your turn',
        caption: 'Tap 3 cards to claim a Set. Find every Set on the board to finish. The clock starts when you press Start.',
        cards: SET_EXAMPLE,
        verdict: 'Set',
        ok: true,
    },
]

const STEP_MS = 3400

function prefersReducedMotion(): boolean {
    try {
        return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    } catch {
        return false
    }
}

export function Tutorial({ variant, onDone }: { readonly variant: 'inline' | 'modal'; readonly onDone: () => void }) {
    const [step, setStep] = useState(0)
    const [paused, setPaused] = useState(false)
    const reduced = useRef(prefersReducedMotion())
    const last = STEPS.length - 1
    const current = STEPS[step] as Step

    // Auto-advance unless paused (hover/focus), reduced motion, or on the last step
    useEffect(() => {
        if (paused || reduced.current || step >= last) return
        const id = window.setTimeout(() => setStep((s) => Math.min(last, s + 1)), STEP_MS)
        return () => window.clearTimeout(id)
    }, [step, paused, last])

    const go = useCallback((n: number) => setStep(Math.max(0, Math.min(last, n))), [last])

    return (
        <section
            className={`tutorial tutorial-${variant}`}
            aria-label="How to spot a Set"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false) }}
        >
            <div className="tutorial-head">
                <span className="tutorial-title">{current.title}</span>
                {variant === 'inline' && step < last && (
                    <button type="button" className="tutorial-link" onClick={onDone}>Skip</button>
                )}
            </div>

            <div className="tutorial-features" aria-hidden>
                {FEATURES.map((f) => (
                    <span key={f} className={`tutorial-feature${current.feature === f ? ' active' : ''}${current.feature === f && !current.ok ? ' bad' : ''}`}>{f}</span>
                ))}
            </div>

            {/* key={step} remounts the stage so its animations replay on every step */}
            <div key={step} className={`tutorial-stage${current.ok ? ' ok' : ' bad'}`}>
                <div className="tutorial-cards" aria-hidden>
                    {current.cards.map((c, i) => (
                        <div
                            key={c.join('-')}
                            className={`tutorial-card${current.oddIndex === i ? ' is-odd' : ''}${!current.feature ? ' glow' : ''}`}
                            style={{ '--i': i } as React.CSSProperties}
                        >
                            <MiniCard card={c} />
                            {current.feature && (
                                <span className="tutorial-chip">{featureLabel(c, current.feature)}</span>
                            )}
                        </div>
                    ))}
                </div>
                <div className={`tutorial-verdict${current.ok ? ' ok' : ' bad'}`}>
                    <span aria-hidden>{current.ok ? '✓' : '✗'}</span> {current.verdict}
                </div>
            </div>

            <p className="tutorial-caption" aria-live="polite">{current.caption}</p>

            <div className="tutorial-nav">
                <button type="button" className="tutorial-arrow" onClick={() => go(step - 1)} disabled={step === 0} aria-label="Previous step">‹</button>
                <div className="tutorial-dots">
                    {STEPS.map((s, i) => (
                        <button
                            key={s.title}
                            type="button"
                            className={`tutorial-dot${i === step ? ' active' : ''}`}
                            onClick={() => go(i)}
                            aria-label={`Go to step ${i + 1}: ${s.title}`}
                            aria-current={i === step ? 'step' : undefined}
                        />
                    ))}
                </div>
                {step < last ? (
                    <button type="button" className="tutorial-arrow" onClick={() => go(step + 1)} aria-label="Next step">›</button>
                ) : (
                    <button type="button" className="tutorial-done" onClick={onDone}>Got it</button>
                )}
            </div>
        </section>
    )
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function TutorialModal({ onClose }: { readonly onClose: () => void }) {
    const dialogRef = useRef<HTMLDivElement>(null)
    // App passes a new onClose on every render (its timer re-renders each second),
    // so read it through a ref; the effect below must only run on mount/unmount
    const onCloseRef = useRef(onClose)
    onCloseRef.current = onClose

    useEffect(() => {
        const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
        const dialog = dialogRef.current
        const focusables = () => (dialog ? Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)) : [])
        focusables()[0]?.focus()

        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onCloseRef.current()
                return
            }
            if (e.key !== 'Tab' || !dialog) return
            // keep Tab / Shift+Tab inside the dialog; the list is re-read because
            // the tutorial's buttons change (Prev disables, Next becomes "Got it")
            const items = focusables()
            const first = items[0]
            const lastItem = items[items.length - 1]
            if (!first || !lastItem) return
            const active = document.activeElement
            if (!dialog.contains(active)) {
                e.preventDefault()
                first.focus()
            } else if (e.shiftKey && active === first) {
                e.preventDefault()
                lastItem.focus()
            } else if (!e.shiftKey && active === lastItem) {
                e.preventDefault()
                first.focus()
            }
        }
        window.addEventListener('keydown', onKey)
        return () => {
            window.removeEventListener('keydown', onKey)
            if (opener?.isConnected) opener.focus()
        }
    }, [])

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div
                ref={dialogRef}
                className="modal-card tutorial-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="tutorial-modal-title"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="modal-header">
                    <strong id="tutorial-modal-title">How to spot a Set</strong>
                    <button type="button" className="modal-close" onClick={onClose} aria-label="Close">×</button>
                </div>
                <div className="modal-body">
                    <Tutorial variant="modal" onDone={onClose} />
                </div>
            </div>
        </div>
    )
}

export default Tutorial
