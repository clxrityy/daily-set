import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React, { useState } from 'react'
import { TutorialModal } from '../src/components/Tutorial'

function Harness({ onClose }: { readonly onClose?: () => void }) {
    const [open, setOpen] = useState(false)
    return (
        <>
            <button type="button" onClick={() => setOpen(true)}>How to play</button>
            <button type="button">Background</button>
            {open && <TutorialModal onClose={() => { onClose?.(); setOpen(false) }} />}
        </>
    )
}

describe('TutorialModal focus management', () => {
    it('moves focus into the dialog on open', async () => {
        const user = userEvent.setup()
        render(<Harness />)
        await user.click(screen.getByRole('button', { name: 'How to play' }))
        expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
    })

    it('keeps Tab and Shift+Tab inside the dialog', async () => {
        const user = userEvent.setup()
        render(<Harness />)
        await user.click(screen.getByRole('button', { name: 'How to play' }))
        const dialog = screen.getByRole('dialog')

        // cycle more times than there are controls, in both directions
        for (let i = 0; i < 15; i++) {
            await user.tab()
            expect(dialog).toContainElement(document.activeElement as HTMLElement)
        }
        for (let i = 0; i < 15; i++) {
            await user.tab({ shift: true })
            expect(dialog).toContainElement(document.activeElement as HTMLElement)
        }
    })

    it('restores focus to the opener when closed', async () => {
        const user = userEvent.setup()
        const onClose = vi.fn()
        render(<Harness onClose={onClose} />)
        const opener = screen.getByRole('button', { name: 'How to play' })
        await user.click(opener)

        fireEvent.keyDown(window, { key: 'Escape' })
        expect(onClose).toHaveBeenCalledTimes(1)
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(opener).toHaveFocus()
    })
})
