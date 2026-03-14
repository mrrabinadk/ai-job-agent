import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { UserProfile, KanbanBoard, AppStatus } from '@/lib/api'

// Demo user id — replace with real Supabase auth uid in production
export const DEMO_USER_ID = 'demo-user-001'

type Store = {
  // User
  userId: string
  profile: UserProfile | null
  setProfile: (p: UserProfile) => void

  // Kanban
  board: KanbanBoard | null
  setBoard: (b: KanbanBoard) => void
  moveCard: (appId: string, from: AppStatus, to: AppStatus) => void

  // Active job panel
  activeJobId: string | null
  setActiveJobId: (id: string | null) => void

  // Gmail token (stored in memory only — never persisted)
  gmailToken: object | null
  setGmailToken: (t: object | null) => void

  // Writing samples
  writingSamples: string[]
  setWritingSamples: (s: string[]) => void
}

export const useStore = create<Store>()(
  persist(
    (set) => ({
      userId: DEMO_USER_ID,
      profile: null,
      setProfile: (profile) => set({ profile }),

      board: null,
      setBoard: (board) => set({ board }),
      moveCard: (appId, from, to) =>
        set((state) => {
          if (!state.board) return state
          const fromCol = state.board[from] ?? []
          const toCol = state.board[to] ?? []
          const card = fromCol.find((a) => a.id === appId)
          if (!card) return state
          return {
            board: {
              ...state.board,
              [from]: fromCol.filter((a) => a.id !== appId),
              [to]: [{ ...card, status: to }, ...toCol],
            },
          }
        }),

      activeJobId: null,
      setActiveJobId: (id) => set({ activeJobId: id }),

      gmailToken: null,
      setGmailToken: (t) => set({ gmailToken: t }),

      writingSamples: [],
      setWritingSamples: (s) => set({ writingSamples: s }),
    }),
    {
      name: 'job-agent-store',
      partialize: (s) => ({ userId: s.userId, profile: s.profile, writingSamples: s.writingSamples }),
    }
  )
)
