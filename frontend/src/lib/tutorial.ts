// First-visit tutorial gating. The tutorial auto-shows until the player
// dismisses or finishes it, or has completed a game at least once.
export const TUTORIAL_KEY = 'ds_tutorial_done_v1'
// Written by useGame when a game is completed (see lib/game.ts)
const COMPLETED_KEY = 'ds_completed_v1'

export function shouldAutoShowTutorial(): boolean {
    try {
        if (localStorage.getItem(TUTORIAL_KEY)) return false
        if (localStorage.getItem(COMPLETED_KEY)) return false
    } catch { /* storage unavailable: show it, it's harmless */ }
    return true
}

export function markTutorialDone(): void {
    try { localStorage.setItem(TUTORIAL_KEY, '1') } catch { /* ignore */ }
}
