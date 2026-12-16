import { create } from 'zustand'

/** "Report a problem" dialog, opened from the Help menu and Settings → Diagnostics. */
export const useReportProblem = create<{ open: boolean; setOpen: (open: boolean) => void }>(
  (set) => ({ open: false, setOpen: (open) => set({ open }) })
)
