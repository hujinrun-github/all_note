import { api } from './client'

export interface QuickCaptureCapabilities {
  available: boolean
  reason?: string
}

export interface QuickCaptureAISchedulePatch {
  recurrence_type: string
  weekly_days?: number[]
  interval?: number
  timing_type?: string
  starts_on?: string
  start_time?: string
  end_time?: string
}

export interface QuickCaptureAIResult {
  title: string
  priority: number
  project?: string
  schedule?: QuickCaptureAISchedulePatch
  ambiguous: boolean
  source: string
}

export async function getQuickCaptureCapabilities() {
  return (
    await api.get<QuickCaptureCapabilities>('/api/quick-capture/capabilities')
  ).data
}

export async function parseQuickCaptureWithAI(text: string, projects: string[]) {
  return (
    await api.post<QuickCaptureAIResult>('/api/quick-capture/parse', {
      text,
      projects,
    })
  ).data
}