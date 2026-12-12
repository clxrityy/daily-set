import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import React from 'react'
import App from '../src/App'
import { Tutorial } from '../src/components/Tutorial'
import { TUTORIAL_KEY, shouldAutoShowTutorial } from '../src/lib/tutorial'

vi.mock('../src/components/Leaderboard', () => ({
    Leaderboard: () => <div />,
}))

const startMock = vi.fn(async (name: string) => ({ name }))
vi.mock('../src/lib/game', async () => {
    const actual = await vi.importActual<any>('../src/lib/game')
    return {
        ...actual,
        useGame: vi.fn(() => ({
            board: [],
            load: vi.fn(async () => { }),
            selected: [],
            toggleSelect: vi.fn(),
            submitSelected: vi.fn(),
            start: startMock,
            startAt: null,
            cleared: [],
            complete: false,
            sessionId: null,
            foundSets: [],
            setBoard: vi.fn(),
        })),
    }
})

const statusMock = vi.fn(async () => ({ completed: false }))
vi.mock('../src/lib/api', () => ({
    loadStatus: () => statusMock(),
}))

beforeEach(() => {
    localStorage.clear()
    document.documentElement.setAttribute('data-theme', 'light')
    statusMock.mockResolvedValue({ completed: false })
    startMock.mockClear()
})

describe('shouldAutoShowTutorial', () => {
    it('shows for a first-time visitor', () => {
        expect(shouldAutoShowTutorial()).toBe(true)
    })

    it('hides once dismissed', () => {
        localStorage.setItem(TUTORIAL_KEY, '1')
        expect(shouldAutoShowTutorial()).toBe(false)
    })

    it('hides for a player who has completed a game', () => {
        localStorage.setItem('ds_completed_v1', JSON.stringify({ date: '2026-01-01', foundSets: [] }))
        expect(shouldAutoShowTutorial()).toBe(false)
    })
})

describe('Tutorial component', () => {
    afterEach(() => {
        vi.useRealTimers()
        vi.unstubAllGlobals()
    })

    it('steps through features manually and finishes with Got it', () => {
        const onDone = vi.fn()
        render(<Tutorial variant="inline" onDone={onDone} />)
        expect(screen.getByText('What is a Set?')).toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: /next step/i }))
        expect(screen.getByText(/one, two, three symbols/i)).toBeInTheDocument()
        expect(screen.getByText('1')).toBeInTheDocument()
        expect(screen.getByText('3')).toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: /step 6: not a set/i }))
        expect(screen.getByText(/two the same and one different/i)).toBeInTheDocument()
        expect(screen.getByText('diamond')).toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: /previous step/i }))
        expect(screen.getByText(/solid, striped, outline/i)).toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: /step 7: your turn/i }))
        expect(screen.queryByRole('button', { name: /skip/i })).not.toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', { name: /got it/i }))
        expect(onDone).toHaveBeenCalledTimes(1)
    })

    it('auto-advances, and pauses while hovered', () => {
        vi.useFakeTimers()
        const { container } = render(<Tutorial variant="inline" onDone={vi.fn()} />)
        act(() => { vi.advanceTimersByTime(3500) })
        expect(screen.getByText(/one, two, three symbols/i)).toBeInTheDocument()

        fireEvent.mouseEnter(container.querySelector('.tutorial') as HTMLElement)
        act(() => { vi.advanceTimersByTime(10000) })
        expect(screen.getByText(/one, two, three symbols/i)).toBeInTheDocument()
    })

    it('does not auto-advance with reduced motion', () => {
        vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q }))
        vi.useFakeTimers()
        render(<Tutorial variant="inline" onDone={vi.fn()} />)
        act(() => { vi.advanceTimersByTime(10000) })
        expect(screen.getByText('What is a Set?')).toBeInTheDocument()
    })

    it('Skip calls onDone', () => {
        const onDone = vi.fn()
        render(<Tutorial variant="inline" onDone={onDone} />)
        fireEvent.click(screen.getByRole('button', { name: /skip/i }))
        expect(onDone).toHaveBeenCalled()
    })
})

describe('Tutorial in the app', () => {
    it('auto-shows for first-timers, and Skip collapses it for good', async () => {
        render(<App />)
        expect(await screen.findByRole('region', { name: /how to spot a set/i })).toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: /skip/i }))
        expect(screen.queryByRole('region', { name: /how to spot a set/i })).not.toBeInTheDocument()
        expect(localStorage.getItem(TUTORIAL_KEY)).toBe('1')
        // Can be reopened from the collapsed link
        fireEvent.click(screen.getByRole('button', { name: /how to spot a set/i }))
        expect(await screen.findByRole('region', { name: /how to spot a set/i })).toBeInTheDocument()
    })

    it('stays collapsed for returning players', async () => {
        localStorage.setItem(TUTORIAL_KEY, '1')
        render(<App />)
        expect(await screen.findByRole('button', { name: /how to spot a set/i })).toBeInTheDocument()
        expect(screen.queryByRole('region', { name: /how to spot a set/i })).not.toBeInTheDocument()
    })

    it('does not block starting the game, and starting dismisses it', async () => {
        render(<App />)
        await screen.findByRole('region', { name: /how to spot a set/i })
        fireEvent.click(screen.getByRole('button', { name: /start game/i }))
        expect(startMock).toHaveBeenCalled()
        expect(localStorage.getItem(TUTORIAL_KEY)).toBe('1')
    })

    it('marks the tutorial done when status says today is already completed', async () => {
        statusMock.mockResolvedValue({ completed: true, seconds: 60, placement: 1 } as any)
        render(<App />)
        await screen.findByText(/already completed today/i)
        expect(localStorage.getItem(TUTORIAL_KEY)).toBe('1')
    })

    it('replays from the menu as a modal that closes on Escape', async () => {
        localStorage.setItem(TUTORIAL_KEY, '1')
        render(<App />)
        fireEvent.click(screen.getByRole('button', { name: /how to play/i }))
        expect(await screen.findByRole('dialog', { name: /how to spot a set/i })).toBeInTheDocument()
        fireEvent.keyDown(window, { key: 'Escape' })
        expect(screen.queryByRole('dialog', { name: /how to spot a set/i })).not.toBeInTheDocument()
    })
})
