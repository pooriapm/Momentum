import type { z } from 'zod'
import { requireSupabase } from '../../platform/data/supabase'
import { assertOnline } from '../../platform/pwa/network'
import { ownAiImportResponseSchema, ownAiPromptResponseSchema } from '../data/contracts'

export type OwnAiPrompt = z.infer<typeof ownAiPromptResponseSchema>['own_ai_prompt']
export type OwnAiImport = z.infer<typeof ownAiImportResponseSchema>['own_ai_import']

/** The server's error code, when the function answered with one. */
export class OwnAiError extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

async function invoke(body: Record<string, unknown>, headers?: Record<string, string>): Promise<unknown> {
  assertOnline()
  const { data, error } = await requireSupabase().functions.invoke('account-data', { body, ...(headers ? { headers } : {}) })
  if (!error) return data
  const response = (error as { context?: unknown }).context
  let code = 'unknown'
  if (response instanceof Response) {
    const detail = await response.json().catch(() => null) as { error?: { code?: unknown } } | null
    if (typeof detail?.error?.code === 'string') code = detail.error.code
  }
  throw new OwnAiError(code)
}

export async function loadOwnAiPrompt(): Promise<OwnAiPrompt> {
  return ownAiPromptResponseSchema.parse(await invoke({ action: 'own-ai-prompt' })).own_ai_prompt
}

/** The answer goes up exactly as the user brought it; reading and checking it is the server's job. */
export async function importOwnAiPlan(answer: string): Promise<OwnAiImport> {
  return ownAiImportResponseSchema.parse(
    await invoke({ action: 'import-own-ai-plan', answer }, { 'Idempotency-Key': crypto.randomUUID() }),
  ).own_ai_import
}
