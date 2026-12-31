import { useQuery } from '@tanstack/react-query'
import { WifiOff } from 'lucide-react'
import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  TabBar,
} from 'glisse'
import { Link, useSearch } from 'wouter'
import { evaluateConsentMigration } from '../../config/consent-migration'
import { FALLBACK_LEGAL_DOCUMENT_VERSIONS, loadLegalDocumentVersions } from '../../config/legal'
import type { AppLocale } from '../../platform/i18n/catalog'
import { useAuth } from '../../platform/auth/auth-context'
import { demoPlan } from '../data/demo'
import { currentLocalDate, loadAccountDashboard } from '../data/repository'
import type { MomentumPlanView } from '../data/types'
import { formatNumber } from '../lib/format'
import { periodPosition } from '../pages/app/today-state'
import { localizedPath } from '../router/route-utils'
import { BrandLockup } from '../ui/OrbitMark'
import { Strokes } from '../ui/Strokes'
import { conceptIcons } from '../ui/icons'
import { Button, PageSkeleton } from '../ui/primitives'
import { appContentSurface, isMembershipRequiredTab, type EntitlementSnapshot } from '../entitlement'
import { EntitlementGate } from '../pages/app/EntitlementGate'
import { PrePlanState } from '../pages/app/PrePlanState'
import { useOfflineBanner } from './useOfflineBanner'
import { Notice } from '../ui/feedback'

export type AppTab = 'today' | 'plan' | 'progress' | 'me'

export interface AppFrameContentContext {
  plan: MomentumPlanView | null
  preview: boolean
  loading: boolean
  loadError: boolean
  onRetry?: () => void
  lastSyncedAt?: string
}

interface AppFrameProps {
  locale: AppLocale
  tab: AppTab
  /** The page shows its own content even before there is a plan. */
  ownContent?: boolean
  /** One task fills the phone's screen, so the tab bar steps aside. */
  focus?: boolean
  children: (context: AppFrameContentContext) => ReactNode
}

const navItems = [
  { key: 'today', icon: conceptIcons.today },
  { key: 'plan', icon: conceptIcons.plan },
  { key: 'progress', icon: conceptIcons.progress },
  { key: 'me', icon: conceptIcons.account },
] as const

function lastSyncedAtFromDashboard(account: unknown) {
  if (!account || typeof account !== 'object' || !('lastSyncedAt' in account)) return undefined
  const value = (account as { lastSyncedAt?: unknown }).lastSyncedAt
  return typeof value === 'string' ? value : undefined
}

function isScrollable(overflowY: string) {
  return overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay'
}

function collectScrollRoots(layout: HTMLElement) {
  const roots: Array<Window | HTMLElement> = [window]
  const workspace = layout.querySelector<HTMLElement>('.app-workspace')
  if (workspace) roots.push(workspace)

  let current: HTMLElement | null = layout
  while (current) {
    if (isScrollable(getComputedStyle(current).overflowY)) roots.push(current)
    current = current.parentElement
  }

  return [...new Set(roots)]
}

function readScrollY(roots: Array<Window | HTMLElement>) {
  return roots.reduce((max, root) => {
    const y = root instanceof HTMLElement ? root.scrollTop : window.scrollY
    return Math.max(max, y)
  }, 0)
}

function attachChromeMinimize(layout: HTMLElement, setMinimized: (value: boolean) => void, onScrollTop?: () => void) {
  const nav = layout.querySelector<HTMLElement>('.app-bottom-nav')
  const roots = collectScrollRoots(layout)
  let lastY = readScrollY(roots)

  const onScroll = () => {
    const compact = Boolean(nav && getComputedStyle(nav).display !== 'none')
    if (!compact) {
      setMinimized(false)
      return
    }

    const y = readScrollY(roots)
    if (y < 24 || y < lastY - 6) {
      setMinimized(false)
      if (y < 8 && onScrollTop) onScrollTop()
    } else if (y > lastY + 6 && y > 48) {
      setMinimized(true)
    }
    lastY = y
  }

  roots.forEach((root) => root.addEventListener('scroll', onScroll, { passive: true }))
  return () => roots.forEach((root) => root.removeEventListener('scroll', onScroll))
}

export function AppFrame({ locale, tab, ownContent = false, focus = false, children }: AppFrameProps) {
  const { t } = useTranslation()
  const { status, user } = useAuth()
  const search = useSearch()
  const preview = new URLSearchParams(search).get('preview') === '1'
  const planQuery = useQuery({
    queryKey: ['active-plan', user?.id, locale],
    queryFn: () => loadAccountDashboard(locale),
    enabled: Boolean(user) && !preview,
    refetchInterval: 5 * 60 * 1_000,
  })
  const legalVersionsQuery = useQuery({
    queryKey: ['legal-document-versions'],
    queryFn: loadLegalDocumentVersions,
    enabled: Boolean(user) && !preview,
    staleTime: 30 * 60 * 1_000,
  })
  const [chromeMinimized, setChromeMinimized] = useState(false)
  const layoutRef = useRef<HTMLDivElement>(null)
  const offlineBanner = useOfflineBanner()
  const operationalTab = isMembershipRequiredTab(tab)
  const loading = !preview && (planQuery.isLoading || planQuery.isFetching) && !planQuery.data
  const loadError = !preview && planQuery.isError
  const showChrome = preview || (status !== 'loading' && Boolean(user) && (!planQuery.isLoading || operationalTab))

  useLayoutEffect(() => {
    if (!showChrome) return
    const layout = layoutRef.current
    if (!layout) return
    return attachChromeMinimize(layout, setChromeMinimized, offlineBanner.dismissOnScrollTop)
  }, [showChrome, offlineBanner.dismissOnScrollTop])

  const account = planQuery.data
  const requiredLegalVersions = legalVersionsQuery.data ?? FALLBACK_LEGAL_DOCUMENT_VERSIONS
  const consentMigration = useMemo(() => {
    if (preview || !account?.consentVersions) return null
    return evaluateConsentMigration({
      terms: account.consentVersions.terms,
      privacy: account.consentVersions.privacy,
      health: account.consentVersions.health,
      healthAcceptedAt: account.healthDataConsentAt,
    }, requiredLegalVersions)
  }, [account, preview, requiredLegalVersions])

  if (!preview && status === 'loading') return <PageSkeleton />
  if (!preview && !user) {
    return (
      <main className="guard-page screen-enter">
        <BrandLockup />
        <h1>{t('auth.titleIn')}</h1>
        <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/auth/sign-in')}>{t('common.signIn')}</Link>
        <Link className="orbit-button orbit-button--secondary" href={localizedPath(locale, '/app/today?preview=1')}>{t('common.preview')}</Link>
      </main>
    )
  }
  if (!preview && planQuery.isLoading && !operationalTab) return <PageSkeleton />

  const plan = preview ? demoPlan : (planQuery.data?.plan ?? null)
  const month = plan ? periodPosition(plan, plan.localDate ?? currentLocalDate(plan.timezone)) : null
  const entitlement: EntitlementSnapshot = {
    aiPlanState: account?.aiPlanAccess.state,
    automationBlocked: account?.onboardingStatus === 'automation_blocked' || account?.aiPlanAccess.state === 'safety_blocked',
    hasSavedPlan: Boolean(plan),
    membership: account?.entitlementStatus ?? plan?.progress.entitlementStatus ?? 'none',
    onboardingStatus: account?.onboardingStatus ?? '',
    periodEnd: account?.entitlementPeriodEnd ?? plan?.progress.entitlementPeriodEnd,
    productRegion: account?.productRegion ?? plan?.progress.productRegion,
    planSourcePreference: account?.planSourcePreference,
  }
  const contentSurface = preview || ownContent ? 'children' : appContentSurface(tab, entitlement)
  const navQuery = preview ? '?preview=1' : ''
  const lastSyncedAt = lastSyncedAtFromDashboard(account)
  const pageContext: AppFrameContentContext = {
    plan,
    preview,
    loading,
    loadError,
    onRetry: preview ? undefined : () => { void planQuery.refetch() },
    ...(lastSyncedAt ? { lastSyncedAt } : {}),
  }
  const pageOwnsPlanQuery = !preview && operationalTab && (loading || (loadError && !planQuery.data))

  return (
    // Glisse's Sidebar: a panel of glass floating over the workspace, which keeps its edge clear of it.
    // It is always open on wide screens (no collapse, no shortcut); below the tablet breakpoint the
    // CSS hides it and the bottom TabBar takes over, so Glisse's overlay mode is never used.
    <SidebarProvider breakpoint={0} className={`app-layout${focus ? ' is-focus' : ''}`} ref={layoutRef} shortcut={false}>
      <Sidebar className="app-sidebar" collapsible="none" value={tab}>
        <SidebarHeader>
          <Link className="app-sidebar__brand" href={localizedPath(locale)}><BrandLockup compact /></Link>
        </SidebarHeader>
        <SidebarContent>
          <nav aria-label={locale === 'fa' ? 'ناوبری برنامه' : 'App navigation'}>
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  {navItems.map(({ key, icon: Icon }) => (
                    <SidebarMenuItem key={key}>
                      <SidebarMenuButton
                        isActive={key === tab}
                        render={<Link aria-current={key === tab ? 'page' : undefined} href={`${localizedPath(locale, `/app/${key}`)}${navQuery}`} />}
                        size="lg"
                        value={key}
                      >
                        <Icon /><span>{t(`nav.${key}`)}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </nav>
        </SidebarContent>
        <SidebarFooter>
          {month ? (
            <div className="app-sidebar__month">
              <p>{locale === 'fa' ? `روز ${formatNumber(month.day, locale)} از ${formatNumber(month.days, locale)}` : `Day ${month.day} of ${month.days}`}</p>
              <Strokes items={Array.from({ length: month.days }, (_, index) => ({ state: index + 1 < month.day ? 'done' : index + 1 === month.day ? 'now' : 'next', tall: month.trainingDays.includes(index + 1) }))} size="sm" />
            </div>
          ) : null}
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="app-workspace">
        {offlineBanner.showBanner ? (
          <Notice className="app-offline-banner">
            <WifiOff size={16} />
            <span>{locale === 'fa' ? 'اینترنت قطع است. برنامه را می‌بینی، ولی ثبت کار نمی‌کند' : 'You are offline. You can read the plan, but not log'}</span>
          </Notice>
        ) : null}
        {consentMigration?.required ? (
          <Notice tone="warning" className="app-consent-banner">
            <span>
              {locale === 'fa'
                ? 'شرایط استفاده یا حریم خصوصی عوض شده است. برای ساخت برنامه‌ی بعدی، دوباره بپذیر.'
                : 'The terms or privacy policy changed. Accept them again to build your next plan.'}
            </span>
            <Link className="orbit-button orbit-button--secondary" href={`${localizedPath(locale, '/onboarding/consent')}?renew=1`}>
              {locale === 'fa' ? 'دیدن و پذیرفتن' : 'Read and accept'}
            </Link>
          </Notice>
        ) : null}
        {preview ? (
          <p className="preview-notice">
            <span>{t('app.previewNotice')}</span>
            <Link className="text-button" href={localizedPath(locale, user ? '/app/today' : '/auth/sign-up')}>{user ? t('app.previewBack') : t('app.previewStart')}</Link>
          </p>
        ) : null}
        {planQuery.isError && planQuery.data ? <div className="app-error-banner">{locale === 'fa' ? 'تازه نشد؛ نسخه‌ی قبلی را می‌بینی' : 'Not refreshed; you are seeing the last copy'}</div> : null}
        {!preview && plan?.contentLocale && plan.contentLocale !== locale ? <div className="app-content-language-note">{locale === 'fa' ? 'این برنامه به انگلیسی ساخته شده است. زبان برنامه‌ی بعدی را در «پاسخ‌های من» عوض کن.' : 'This plan was written in Persian. Change the language of the next one in My answers.'}</div> : null}
        <div className="app-content">{pageOwnsPlanQuery
          ? children(pageContext)
          : !preview && planQuery.isError && !planQuery.data
          ? <div className="app-load-error" role="alert"><strong>{locale === 'fa' ? 'برنامه‌ات باز نشد' : 'Your plan did not load'}</strong><p>{locale === 'fa' ? 'اینترنت را بررسی کن و دوباره امتحان کن. چیزی پاک نشده است.' : 'Check your connection and try again. Nothing was lost.'}</p><Button onClick={() => void planQuery.refetch()} type="button">{locale === 'fa' ? 'تلاش دوباره' : 'Try again'}</Button></div>
          : contentSurface === 'entitlement'
            ? <EntitlementGate locale={locale} snapshot={entitlement} />
            : contentSurface === 'preplan' && account
              ? <PrePlanState account={account} locale={locale} />
              : children(pageContext)}</div>
      </SidebarInset>
      <nav
        aria-label={locale === 'fa' ? 'ناوبری اصلی' : 'Primary navigation'}
        className={`app-bottom-nav${chromeMinimized ? ' is-minimized' : ''}`}
      >
        {/* Glisse 1.0.2's TabBar places its lens left-to-right even in an RTL page. For Persian the bar
            is laid out LTR with the tabs reversed: Today stays at the right edge and the lens lands on
            the current tab. Arrow keys still move visually, as they would in a mirrored bar. */}
        <TabBar
          dir={locale === 'fa' ? 'ltr' : undefined}
          items={(locale === 'fa' ? [...navItems].reverse() : navItems).map(({ key, icon: Icon }) => ({
            value: key,
            label: t(`nav.${key}`),
            icon: <Icon />,
            href: `${localizedPath(locale, `/app/${key}`)}${navQuery}`,
          }))}
          link={Link}
          value={tab}
        />
      </nav>
    </SidebarProvider>
  )
}
