import type { User } from '@supabase/supabase-js'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import i18n from 'i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../../../platform/auth/auth-context'
import { I18nProvider } from '../../../platform/i18n/I18nProvider'
import { useOnlineStatus } from '../../../platform/pwa/network'
import {
  completeOnboarding,
  createStarterPlan,
  deleteOnboardingDraft,
  discardBodyReport,
  loadOnboardingDraft,
  requestPlanGeneration,
  saveOnboardingBodyMeasurements,
  saveOnboardingDraft,
} from '../../onboarding/repository'
import type { OnboardingStepKey } from '../../onboarding/schema'
import { OnboardingPage } from './OnboardingPage'
import { OnboardingResumePage } from './OnboardingResumePage'

vi.mock('../../../platform/pwa/network', () => ({
  useOnlineStatus: vi.fn(() => true),
  assertOnline: vi.fn(),
}))

vi.mock('../../onboarding/repository', () => ({
  loadOnboardingDraft: vi.fn(),
  saveOnboardingDraft: vi.fn(),
  completeOnboarding: vi.fn(),
  createStarterPlan: vi.fn(),
  deleteOnboardingDraft: vi.fn(),
  discardBodyReport: vi.fn(),
  requestPlanGeneration: vi.fn(),
  saveOnboardingBodyMeasurements: vi.fn(),
}))

const online = vi.mocked(useOnlineStatus)
const loadDraft = vi.mocked(loadOnboardingDraft)
const saveDraft = vi.mocked(saveOnboardingDraft)
const complete = vi.mocked(completeOnboarding)
const createStarter = vi.mocked(createStarterPlan)
const generate = vi.mocked(requestPlanGeneration)
const discardReport = vi.mocked(discardBodyReport)
const saveBodyMeasurements = vi.mocked(saveOnboardingBodyMeasurements)

const user = {
  app_metadata: {},
  aud: 'authenticated',
  created_at: '2026-08-10T08:00:00.000Z',
  email: 'sara@example.com',
  id: '2f02a069-5294-4dee-92dc-2ecfe077902b',
  user_metadata: { name: 'Sara' },
} as User

const auth: AuthContextValue = {
  isConfigured: true,
  requestPasswordReset: vi.fn(),
  resendConfirmation: vi.fn(),
  session: null,
  signIn: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
  status: 'authenticated',
  updatePassword: vi.fn(),
  user,
}

const completeDraft: Record<string, string> = {
  allergies: 'peanut',
  birthDate: '1992-05-18',
  cookingConstraints: '30 minutes',
  country: 'IR',
  dietStyle: 'omnivore',
  eatingDisorderHistory: 'no',
  favoriteFoods: 'chicken, yogurt',
  firstName: 'Sara',
  foodBudget: 'standard',
  goalType: 'fat_loss',
  groceryPreferences: 'weekly shop',
  healthDataConsent: 'yes',
  heightCm: '168',
  highRiskCondition: 'no',
  injuryLimitation: 'no',
  pregnancyOrBreastfeeding: 'no',
  preferredOptionCount: '3',
  primaryActivity: 'strength',
  privacyAccepted: 'yes',
  requestedMealCount: '3',
  requestedMealPattern: '3 meals',
  restaurantMealsPerWeek: '0',
  sex: 'female',
  targetWeightKg: '64',
  termsAccepted: 'yes',
  trainingAvailability: 'evenings',
  trainingDays: '3',
  trainingDuration: '60',
  trainingDurationPreset: '60',
  trainingExperience: 'intermediate',
  trainingLocation: 'home',
  trainingStartTime: '18:30',
  trainingWeekdays: '1,3,5',
  urgentSymptoms: 'no',
  weightKg: '72.4',
  workSchedule: 'weekdays',
}

function renderStep(step: OnboardingStepKey, values: Record<string, string> = completeDraft, locale: 'en' | 'fa' = 'en') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  loadDraft.mockResolvedValue({ currentStep: step, values })
  return { client, ...render(
    <I18nProvider>
      <AuthContext.Provider value={auth}>
        <QueryClientProvider client={client}>
          <OnboardingPage locale={locale} step={step} />
        </QueryClientProvider>
      </AuthContext.Provider>
    </I18nProvider>,
  ) }
}

describe('OnboardingPage inventory states', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
    online.mockReturnValue(true)
    saveDraft.mockResolvedValue(undefined)
    discardReport.mockReset()
    discardReport.mockResolvedValue(undefined)
    saveBodyMeasurements.mockResolvedValue(undefined)
    complete.mockResolvedValue({
      automation_block_reason: null,
      country_code: 'IR',
      goal_id: '513bc02f-9b72-42f7-b518-ab2542f4cb08',
      status: 'complete',
    })
    vi.mocked(deleteOnboardingDraft).mockResolvedValue(undefined)
  })

  it('ONB-03 asks who you are, with Iran filled in', async () => {
    renderStep('basics')
    expect(await screen.findByRole('heading', { name: 'About you' })).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Questions progress' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Female' })).toBeChecked()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Where do you live?' })).toHaveValue('Iran')
  })

  it('ONB-04 names the under-18 boundary without leaving Basics', async () => {
    renderStep('basics', { ...completeDraft, birthDate: '2012-05-18' })
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
    expect(await screen.findByText(/you must be at least 18/i)).toBeInTheDocument()
    expect(saveDraft).not.toHaveBeenCalled()
  })

  it('moves focus to the first invalid answer', async () => {
    renderStep('basics', { ...completeDraft, firstName: '' })
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveFocus())
    expect(saveDraft).not.toHaveBeenCalled()
  })

  it('explains disabled navigation while offline', async () => {
    online.mockReturnValue(false)
    renderStep('basics')
    expect(await screen.findByText(/continue when you are back/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled()
  })

  it('ONB-10 continues after eligible health answers, with the optional notes folded away', async () => {
    renderStep('health')
    expect(await screen.findByRole('button', { name: 'Continue' })).toBeEnabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(document.querySelector('.onboarding-extra')).not.toHaveAttribute('open')
  })

  it('reveals the matching health path while preserving optional answers across a safety toggle', async () => {
    renderStep('health', {
      ...completeDraft,
      medications: 'Prescription A',
      medicalNotes: 'Knee sensitivity',
      supplements: 'Vitamin D',
    })

    expect(await screen.findByDisplayValue('Prescription A')).toBeInTheDocument()
    const highRisk = () => within(screen.getByRole('radiogroup', { name: /diabetes, kidney, liver/i }))
    fireEvent.click(highRisk().getByRole('radio', { name: 'Yes' }))

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument())
    expect(screen.getByRole('heading', { name: /an automatic plan does not suit you/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Safety guidance' })).toBeInTheDocument()

    fireEvent.click(highRisk().getByRole('radio', { name: 'No' }))

    expect(await screen.findByDisplayValue('Prescription A')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Knee sensitivity')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Vitamin D')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Safety guidance' })).not.toBeInTheDocument()
  })

  it('ONB-11 stops after an automated-plan block and does not continue collection', async () => {
    renderStep('health', { ...completeDraft, highRiskCondition: 'yes' })
    expect(await screen.findByRole('heading', { name: /an automatic plan does not suit you/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save and exit' })).toBeEnabled()
    expect(screen.getByRole('link', { name: 'Safety guidance' })).toHaveAttribute('href', '/en/safety')
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument()
    expect(screen.getByText(/should come from a doctor or dietitian/i)).toBeInTheDocument()
  })

  it('ONB-12 keeps an urgent-help boundary and a safe exit', async () => {
    renderStep('health', { ...completeDraft, urgentSymptoms: 'yes' })
    expect(await screen.findByRole('heading', { name: /get help first/i })).toBeInTheDocument()
    expect(screen.getByText(/call your local emergency services now/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument()
  })

  it('ONB-13 and ONB-14 ask what the other allergy is, and say what it means', async () => {
    renderStep('food', { ...completeDraft, allergies: 'peanut' })
    expect(await screen.findByRole('checkbox', { name: 'Peanut' })).toBeChecked()
    const other = () => screen.getByRole('checkbox', { name: 'Something else' })
    expect(screen.queryByLabelText('What is it?')).not.toBeInTheDocument()
    fireEvent.click(other())
    expect(screen.getByLabelText('What is it?')).toBeEnabled()
    expect(document.querySelector('.onboarding-card .notice, .onboarding-card [role="alert"], .onboarding-card [role="status"]')).not.toBeNull()
    fireEvent.click(other())
    expect(screen.queryByLabelText('What is it?')).not.toBeInTheDocument()
  })

  it('review lists the answers without a plan-source choice', async () => {
    renderStep('review')
    expect(await screen.findByText(/Sara · Female · May 18, 1992 · Iran/i)).toBeInTheDocument()
    expect(screen.getByText(/Allergies: Peanut/i)).toBeInTheDocument()
    expect(screen.getByText(/3 days a week · Strength · Months to two years · Home/i)).toBeInTheDocument()
    expect(screen.getByText(/3 meals \/ 3 options/i)).toBeInTheDocument()
    expect(screen.queryByText(/3 meals · 3 meals \/ 3 options/i)).not.toBeInTheDocument()
    expect(screen.getByText('You accepted all three')).toBeInTheDocument()
    expect(screen.queryByText('2026-08-01-alpha')).not.toBeInTheDocument()
  })

  it('changes options per meal only with plus and minus between 1 and 4', async () => {
    renderStep('food')
    fireEvent.click(await screen.findByText(/budget, cooking and eating out/i))
    const options = within(screen.getByRole('spinbutton', { name: 'Options per meal' }).closest('.number-stepper, .orbit-field, .orbit-stepper') as HTMLElement)
    expect(await screen.findByRole('spinbutton', { name: 'Options per meal' })).toHaveAttribute('aria-valuenow', '3')
    expect(screen.queryByRole('textbox', { name: 'Options per meal' })).not.toBeInTheDocument()
    fireEvent.click(options.getByRole('button', { name: 'Increase' }))
    expect(screen.getByRole('spinbutton', { name: 'Options per meal' })).toHaveAttribute('aria-valuenow', '4')
    expect(options.getByRole('button', { name: 'Increase' })).toBeDisabled()
    fireEvent.click(options.getByRole('button', { name: 'Decrease' }))
    expect(screen.getByRole('spinbutton', { name: 'Options per meal' })).toHaveAttribute('aria-valuenow', '3')
  })

  it('ONB-17 hides equipment for outdoor training', async () => {
    renderStep('training', { ...completeDraft, trainingLocation: 'outdoor', equipment: '' })
    expect(await screen.findByRole('radio', { name: 'Outdoors' })).toBeChecked()
    expect(screen.queryByLabelText(/what equipment/i)).not.toBeInTheDocument()
  })

  it('counts the training days from the weekdays, and asks nothing more without them', async () => {
    renderStep('training', { ...completeDraft, trainingDays: '', trainingWeekdays: '', trainingDurationPreset: 'custom', trainingDuration: '' })
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Not training for now' }))
    expect(screen.queryByRole('radiogroup', { name: /how long is a session/i })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Monday' }))
    expect(screen.getByRole('checkbox', { name: 'Not training for now' })).not.toBeChecked()
    expect(screen.getByRole('radiogroup', { name: /how long is a session/i })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: '60 minutes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(saveDraft).toHaveBeenCalledWith(user.id, 'review', expect.objectContaining({ trainingDays: '1', trainingWeekdays: '1' })))
  })

  it('keeps a private report attached when deletion cannot be confirmed', async () => {
    discardReport.mockRejectedValueOnce(new Error('storage unavailable'))
    renderStep('goal', {
      ...completeDraft,
      bodyReportId: '31313131-3131-4131-8131-313131313131',
      bodyReportPath: `${user.id}/body-report.pdf`,
      bodySource: 'report',
    })
    fireEvent.click(await screen.findByRole('button', { name: /remove file/i }))
    expect(await screen.findByText(/the file was not removed/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /remove file/i })).toBeInTheDocument()
    expect(discardReport).toHaveBeenCalledWith(
      user.id,
      '31313131-3131-4131-8131-313131313131',
      `${user.id}/body-report.pdf`,
    )
  })

  it('persists safety answers before leaving a stopped health flow', async () => {
    renderStep('health', { ...completeDraft, highRiskCondition: 'yes' })
    fireEvent.click(await screen.findByRole('button', { name: 'Save and exit' }))
    await waitFor(() => expect(saveDraft).toHaveBeenCalledWith(
      user.id,
      'health',
      expect.objectContaining({ highRiskCondition: 'yes' }),
    ))
  })

  it('keeps the stored report while offline', async () => {
    online.mockReturnValue(false)
    renderStep('goal', {
      ...completeDraft,
      bodyReportId: '31313131-3131-4131-8131-313131313131',
      bodyReportPath: `${user.id}/body-report.pdf`,
      bodySource: 'report',
    })
    expect(await screen.findByRole('button', { name: /remove file/i })).toBeDisabled()
  })

  it('shows a recoverable error when restart deletion fails', async () => {
    vi.mocked(deleteOnboardingDraft).mockRejectedValueOnce(new Error('offline'))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    loadDraft.mockResolvedValue({ currentStep: 'food', values: completeDraft })
    render(
      <I18nProvider><AuthContext.Provider value={auth}><QueryClientProvider client={client}>
        <OnboardingResumePage locale="en" />
      </QueryClientProvider></AuthContext.Provider></I18nProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Start over' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/that did not start over/i)
    expect(screen.getByRole('heading', { name: 'Continue where you left off' })).toBeInTheDocument()
  })

  it('ONB-27 and ONB-28 finish into the lifecycle gate without generating a plan', async () => {
    vi.mocked(deleteOnboardingDraft).mockClear()
    renderStep('review')
    expect(await screen.findByRole('button', { name: 'Confirm and continue' })).toBeInTheDocument()
    expect(screen.getByText(/build the plan for free with your own AI/i)).toBeInTheDocument()
    expect(screen.queryByText(/add a payment method/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/authoritative source/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/gift/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/iranian version/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /generate my plan/i })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and continue' }))
    await waitFor(() => expect(complete).toHaveBeenCalled())
    expect(generate).not.toHaveBeenCalled()
    expect(createStarter).not.toHaveBeenCalled()
    expect(deleteOnboardingDraft).not.toHaveBeenCalled()
  })

  it('ONB-02 resumes the earliest incomplete step and keeps restart secondary', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    loadDraft.mockResolvedValue({ currentStep: 'food', values: completeDraft })
    render(
      <I18nProvider>
        <AuthContext.Provider value={auth}>
          <QueryClientProvider client={client}>
            <OnboardingResumePage locale="en" />
          </QueryClientProvider>
        </AuthContext.Provider>
      </I18nProvider>,
    )
    expect(await screen.findByRole('heading', { name: 'Continue where you left off' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Continue the questions' })).toHaveAttribute('href', '/en/onboarding/review')
    expect(screen.getByRole('button', { name: 'Start over' })).toBeInTheDocument()
  })
  it('updates the shared draft before the next keyed step mounts', async () => {
    const { client } = renderStep('consent', completeDraft)
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(client.getQueryData(['onboarding-draft', user.id])).toMatchObject({
      currentStep: 'health', values: { healthDataConsent: 'yes' },
    }))
  })

  it('restores the signed-in user\'s in-memory edits after auth finishes loading', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(['onboarding-unsaved', user.id, 'basics'], { firstName: 'Unsaved Sara' })
    loadDraft.mockResolvedValue({ currentStep: 'basics', values: { ...completeDraft, firstName: 'Saved Sara' } })
    const loadingAuth = { ...auth, status: 'loading' as const, user: null }
    const view = render(
      <I18nProvider>
        <AuthContext.Provider value={loadingAuth}>
          <QueryClientProvider client={client}>
            <OnboardingPage locale="en" step="basics" />
          </QueryClientProvider>
        </AuthContext.Provider>
      </I18nProvider>,
    )

    view.rerender(
      <I18nProvider>
        <AuthContext.Provider value={auth}>
          <QueryClientProvider client={client}>
            <OnboardingPage locale="en" step="basics" />
          </QueryClientProvider>
        </AuthContext.Provider>
      </I18nProvider>,
    )

    expect(await screen.findByDisplayValue('Unsaved Sara')).toBeInTheDocument()
    expect(client.getQueryData(['onboarding-unsaved', user.id, 'basics'])).toEqual({ firstName: 'Unsaved Sara' })
  })

  it('starts the three permissions empty when the legal text has changed', async () => {
    window.history.replaceState({}, '', '/en/onboarding/consent?renew=1')
    try {
      renderStep('consent')
      const boxes = await screen.findAllByRole('checkbox')
      expect(boxes).toHaveLength(3)
      boxes.forEach((box) => expect(box).not.toBeChecked())
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
      expect(await screen.findAllByText('This answer is needed')).toHaveLength(3)
    } finally {
      window.history.replaceState({}, '', '/')
    }
  })

  it('shows body numbers in Persian digits and saves them in Latin ones', async () => {
    await i18n.changeLanguage('fa')
    renderStep('basics', completeDraft, 'fa')
    const height = await screen.findByLabelText(/قد/)
    expect(height).toHaveValue('۱۶۸')
    fireEvent.change(height, { target: { value: '۱۷۰' } })
    fireEvent.click(screen.getByRole('button', { name: 'ادامه' }))
    await waitFor(() => expect(saveDraft).toHaveBeenCalledWith(user.id, 'consent', expect.objectContaining({ heightCm: '170' })))
  })

})
