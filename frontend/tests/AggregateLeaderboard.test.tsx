import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import React from 'react'
import { AggregateLeaderboard, periodLabel } from '../src/components/AggregateLeaderboard'
import { loadAggregateLeaderboard } from '../src/lib/api'

vi.mock('../src/lib/api', () => ({
    loadAggregateLeaderboard: vi.fn(),
}))

const mockLoad = loadAggregateLeaderboard as unknown as ReturnType<typeof vi.fn>

const PAST_WEEK = {
    period: 'weekly',
    start: '2025-03-03',
    end: '2025-03-09',
    leaders: [
        { username: 'alice', days_played: 5, avg_effective: 61.6, best: 40, total_sets: 12 },
        { username: 'bob', days_played: 3, avg_effective: 30, best: 25, total_sets: 4 },
    ],
}

beforeEach(() => {
    mockLoad.mockReset()
})

describe('periodLabel', () => {
    it('formats weeks as a range and months by name', () => {
        expect(periodLabel('weekly', '2025-03-03', '2025-03-09')).toMatch(/Mar 3.*Mar 9, 2025/)
        expect(periodLabel('monthly', '2025-03-01', '2025-03-31')).toMatch(/March 2025/)
    })
})

describe('AggregateLeaderboard', () => {
    it('renders ranked rows with formatted times', async () => {
        mockLoad.mockResolvedValue(PAST_WEEK)
        render(<AggregateLeaderboard period="weekly" />)

        expect(await screen.findByText('alice')).toBeInTheDocument()
        expect(mockLoad).toHaveBeenCalledWith({ period: 'weekly', date: undefined, limit: 25 })
        const rows = screen.getAllByRole('row').slice(1)
        expect(rows).toHaveLength(2)
        expect(rows[0]).toHaveTextContent(/1alice501:0200:4012/)
        expect(rows[1]).toHaveTextContent(/2bob300:3000:254/)
    })

    it('steps to previous and next periods by date', async () => {
        mockLoad.mockResolvedValueOnce(PAST_WEEK)
        render(<AggregateLeaderboard period="weekly" />)
        await screen.findByText('alice')

        mockLoad.mockResolvedValueOnce({ ...PAST_WEEK, start: '2025-02-24', end: '2025-03-02', leaders: [] })
        fireEvent.click(screen.getByRole('button', { name: /previous week/i }))
        await waitFor(() => expect(mockLoad).toHaveBeenLastCalledWith({ period: 'weekly', date: '2025-03-02', limit: 25 }))
        expect(await screen.findByText(/no completions this week yet/i)).toBeInTheDocument()

        mockLoad.mockResolvedValueOnce(PAST_WEEK)
        fireEvent.click(screen.getByRole('button', { name: /next week/i }))
        await waitFor(() => expect(mockLoad).toHaveBeenLastCalledWith({ period: 'weekly', date: '2025-03-03', limit: 25 }))
        expect(await screen.findByText('alice')).toBeInTheDocument()
    })

    it('disables Next on the current period and marks it as in progress', async () => {
        const today = new Date().toISOString().slice(0, 10)
        mockLoad.mockResolvedValue({ period: 'monthly', start: today, end: today, leaders: [] })
        render(<AggregateLeaderboard period="monthly" />)

        expect(await screen.findByText(/no completions this month yet/i)).toBeInTheDocument()
        expect(screen.getByText(/so far/i)).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /next month/i })).toBeDisabled()
        expect(screen.getByRole('button', { name: /previous month/i })).toBeEnabled()
    })

    it('shows an error message on failure', async () => {
        mockLoad.mockRejectedValue({ detail: 'Too many requests' })
        render(<AggregateLeaderboard period="weekly" />)
        expect(await screen.findByText(/too many requests/i)).toBeInTheDocument()
    })

    it('retries a failed period request for the same date', async () => {
        mockLoad.mockResolvedValueOnce(PAST_WEEK)
        render(<AggregateLeaderboard period="weekly" />)
        await screen.findByText('alice')

        mockLoad.mockRejectedValueOnce({ detail: 'Network down' })
        fireEvent.click(screen.getByRole('button', { name: /previous week/i }))
        expect(await screen.findByText(/network down/i)).toBeInTheDocument()

        mockLoad.mockResolvedValueOnce({ ...PAST_WEEK, start: '2025-02-24', end: '2025-03-02' })
        fireEvent.click(screen.getByRole('button', { name: /retry/i }))
        await waitFor(() => expect(mockLoad).toHaveBeenCalledTimes(3))
        expect(mockLoad).toHaveBeenLastCalledWith({ period: 'weekly', date: '2025-03-02', limit: 25 })
        expect(await screen.findByText('alice')).toBeInTheDocument()
        expect(screen.queryByText(/network down/i)).not.toBeInTheDocument()
    })

    it('can recover from an initial load failure', async () => {
        mockLoad.mockRejectedValueOnce({ detail: 'Network down' })
        render(<AggregateLeaderboard period="weekly" />)
        expect(await screen.findByText(/network down/i)).toBeInTheDocument()

        mockLoad.mockResolvedValueOnce(PAST_WEEK)
        fireEvent.click(screen.getByRole('button', { name: /retry/i }))
        expect(await screen.findByText('alice')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /previous week/i })).toBeEnabled()
    })
})
