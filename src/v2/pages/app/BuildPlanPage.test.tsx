import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { importOwnAiPlan, loadOwnAiPrompt, OwnAiError } from '../../own-ai/own-ai-plan'
import { BuildPlanPage } from './BuildPlanPage'

vi.mock('../../../platform/pwa/network', () => ({ assertOnline: vi.fn(), useOnlineStatus: () => true }))
vi.mock('../../analytics/events', () => ({ eventContext: () => ({}), trackProductEvent: vi.fn() }))
vi.mock('../../own-ai/own-ai-plan', async (original) => ({
  ...await original<typeof import('../../own-ai/own-ai-plan')>(),
  importOwnAiPlan: vi.fn(),
  loadOwnAiPrompt: vi.fn(),
}))

const writeText = vi.fn()

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}><BuildPlanPage locale="en" /></QueryClientProvider>,
  )
}

async function openLastStep() {
  fireEvent.click(await screen.findByRole('button', { name: /Bring the answer back/ }))
}

describe('BuildPlanPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    writeText.mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    vi.mocked(loadOwnAiPrompt).mockResolvedValue({
      version: 'own-ai-prompt/1.0.0',
      file_name: 'momentum-plan.json',
      prompt: 'PROMPT TEXT',
      targets: { calories: 1570, protein_g: 130, training_days_per_week: 3, meals_per_day: 3 },
    })
  })

  it('copies the text, says what is in it, and opens the next step', async () => {
    renderPage()
    const copy = await screen.findByRole('button', { name: 'Copy the text' })
    expect(screen.getByText(/you hand them to an outside tool yourself/i)).toBeInTheDocument()
    fireEvent.click(copy)
    expect(await screen.findByRole('link', { name: /ChatGPT/ })).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledWith('PROMPT TEXT')
    fireEvent.click(screen.getByRole('button', { name: 'I have the answer' }))
    expect(screen.getByRole('button', { name: 'Paste the answer' })).toBeInTheDocument()
  })

  it('sends a chosen file and opens the finished plan', async () => {
    vi.mocked(importOwnAiPlan).mockResolvedValue({ status: 'imported', plan_id: crypto.randomUUID(), plan_version_id: crypto.randomUUID(), auto_fixes: 0 })
    const { container } = renderPage()
    await openLastStep()
    const file = new File(['{"days":[]}'], 'momentum-plan.json', { type: 'application/json' })
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } })
    expect(await screen.findByRole('link', { name: 'See today' })).toHaveAttribute('href', '/en/app/today')
    expect(importOwnAiPlan).toHaveBeenCalledWith('{"days":[]}')
  })

  it('hands over the fix message when the file needs changes', async () => {
    vi.mocked(importOwnAiPlan).mockResolvedValue({ status: 'needs_changes', reason: 'needs_changes', areas: ['food'], issue_count: 2, repair_prompt: 'FIX THESE' })
    renderPage()
    await openLastStep()
    fireEvent.click(screen.getByRole('button', { name: 'Paste it by hand' }))
    fireEvent.change(screen.getByLabelText('Paste the answer here'), { target: { value: 'an answer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Build the plan' }))
    expect(await screen.findByText(/2 things need fixing \(food\)/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Copy the fix message' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('FIX THESE'))
  })

  it('explains why a prompt is not available', async () => {
    vi.mocked(loadOwnAiPrompt).mockRejectedValue(new OwnAiError('SAFETY_BLOCKED'))
    renderPage()
    expect(await screen.findByText(/not suitable for the health details/)).toBeInTheDocument()
  })
})
