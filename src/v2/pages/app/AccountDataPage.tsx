import { useModalDismiss } from '../../components/use-modal-dismiss'
import { ChevronLeft, Download, ShieldAlert, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import {
  deleteAccount,
  downloadAccountExport,
  exportAccountData,
  loadAccountDeletionStatus,
  loadAccountExportStatus,
} from '../../data/repository'
import type { AccountExportResponse } from '../../data/contracts'
import { localizedPath } from '../../router/route-utils'
import { Input } from '../../ui/FormControls'
import { Button, ContentCard, StatusPill } from '../../ui/primitives'
import { ModalShell } from '../../components/ModalShell'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { EXPORT_TTL_MS, type DeleteStatus, type ExportStatus } from './me-state'
import { Page, PageHeader } from '../../ui/layout'
import { PrivacyChoices } from './PrivacyChoices'
import { Notice } from '../../ui/feedback'
import '../../../styles/me.css'

function exportStatusFromRequest(result: AccountExportResponse | { export_request: AccountExportResponse['export_request'] | null }): ExportStatus {
  const row = result.export_request
  if (!row) return 'idle'
  if (row.status === 'ready' && row.expires_at && Date.parse(row.expires_at) <= Date.now()) return 'expired'
  return row.status
}

function applyExportPayload(
  payload: AccountExportResponse['export'] | null | undefined,
  urlRef: { current: string },
  setDownloadUrl: (url: string) => void,
  setReadyAt: (value: number) => void,
) {
  if (!payload) return false
  if (urlRef.current) URL.revokeObjectURL(urlRef.current)
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  urlRef.current = url
  setDownloadUrl(url)
  setReadyAt(Date.parse(payload.generated_at) || Date.now())
  return true
}

export function AccountDataPage({
  locale,
  preview,
  exportState,
  deleteState,
}: {
  locale: AppLocale
  preview: boolean
  exportState?: ExportStatus
  deleteState?: DeleteStatus
}) {
  const [, navigate] = useLocation()
  const online = useOnlineStatus()
  const fa = locale === 'fa'
  const [exportStatus, setExportStatus] = useState<ExportStatus>(exportState ?? 'idle')
  const [deleteStatus, setDeleteStatus] = useState<DeleteStatus>(deleteState ?? 'idle')
  const [deleteOpen, setDeleteOpen] = useState(deleteState === 'review')
  const dismissDelete = () => { setDeleteOpen(false); if (deleteStatus === 'review') setDeleteStatus('idle') }
  const { modalRef, onClose: closeDelete } = useModalDismiss(dismissDelete)
  const [confirmation, setConfirmation] = useState('')
  const [readyAt, setReadyAt] = useState<number | undefined>(undefined)
  const [downloadUrl, setDownloadUrl] = useState('')
  const [error, setError] = useState(deleteState === 'failed'
    ? (locale === 'fa' ? 'حساب حذف نشد. دوباره امتحان کن (کد DEL-ERR-09)' : 'The account was not deleted. Try again (code DEL-ERR-09)')
    : '')
  const urlRef = useRef('')

  useEffect(() => {
    if (preview) return
    let cancelled = false
    void Promise.all([
      loadAccountExportStatus(),
      loadAccountDeletionStatus(),
    ]).then(([exportResult, deletionResult]) => {
      if (cancelled) return
      const nextExport = exportStatusFromRequest(exportResult)
      setExportStatus(nextExport)
      if (exportResult.export_request?.ready_at) {
        setReadyAt(Date.parse(exportResult.export_request.ready_at))
      }
      if (deletionResult.deletion_request?.status === 'pending') setDeleteStatus('pending')
      if (deletionResult.deletion_request?.status === 'failed') setDeleteStatus('failed')
    }).catch(() => undefined)
    return () => { cancelled = true }
  }, [preview])

  useEffect(() => {
    if (exportStatus !== 'ready' || readyAt == null) return
    const remaining = Math.max(1, EXPORT_TTL_MS - (Date.now() - readyAt))
    const timer = window.setTimeout(() => setExportStatus('expired'), remaining)
    return () => window.clearTimeout(timer)
  }, [exportStatus, readyAt])

  useEffect(() => () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
  }, [])

  async function requestExport() {
    if (preview) {
      setExportStatus('pending')
      window.setTimeout(() => {
        setReadyAt(Date.now())
        setExportStatus('ready')
      }, 10)
      return
    }
    setExportStatus('pending')
    setError('')
    try {
      const result = await exportAccountData()
      const next = exportStatusFromRequest(result)
      if (next === 'ready') applyExportPayload(result.export, urlRef, setDownloadUrl, setReadyAt)
      setExportStatus(next)
    } catch {
      setExportStatus('failed')
      setError(fa ? 'فایل ساخته نشد. داده‌هایت سر جایش است.' : 'The file was not prepared. Your data is untouched.')
    }
  }

  async function downloadReady() {
    if (downloadUrl) {
      const anchor = document.createElement('a')
      anchor.href = downloadUrl
      anchor.download = `momentum-account-export-${new Date().toISOString().slice(0, 10)}.json`
      anchor.click()
      return
    }
    if (preview) return
    try {
      const result = await downloadAccountExport()
      if (!applyExportPayload(result.export, urlRef, setDownloadUrl, setReadyAt) || !urlRef.current) return
      const anchor = document.createElement('a')
      anchor.href = urlRef.current
      anchor.download = `momentum-account-export-${new Date().toISOString().slice(0, 10)}.json`
      anchor.click()
    } catch {
      setExportStatus('failed')
      setError(fa ? 'فایل ساخته نشد. داده‌هایت سر جایش است.' : 'The file was not prepared. Your data is untouched.')
    }
  }

  async function removeAccount() {
    if (confirmation !== 'DELETE') return
    setDeleteStatus('pending')
    setError('')
    try {
      if (!preview) await deleteAccount()
      setDeleteStatus('complete')
      setDeleteOpen(false)
      if (!preview) {
        navigate(localizedPath(locale))
        window.location.reload()
      }
    } catch {
      setDeleteStatus('failed')
      setError(fa ? 'حساب حذف نشد. دوباره امتحان کن (کد DEL-ERR-09)' : 'The account was not deleted. Try again (code DEL-ERR-09)')
    }
  }

  if (deleteStatus === 'complete') {
    return (
      <Page name="account-data">
        <ContentCard className="account-state-card">
          <StatusPill tone="success">{fa ? 'حذف کامل شد' : 'Deletion complete'}</StatusPill>
          <h1>{fa ? 'حسابت پاک شد' : 'Your account is gone'}</h1>
          <Link className="orbit-button orbit-button--primary" href={localizedPath(locale)}>{fa ? 'بازگشت به صفحه اصلی' : 'Back to home'}</Link>
        </ContentCard>
      </Page>
    )
  }

  return (
    <Page name="account-data">
      <PageHeader
        title={fa ? 'داده و حریم خصوصی' : 'Data and privacy'}
        actions={<><Link className="orbit-button orbit-button--secondary" href={`${localizedPath(locale, '/app/me')}${preview ? '?preview=1' : ''}`}><ChevronLeft className="directional-icon" size={17} />{fa ? 'حساب من' : 'Back to Me'}</Link></>}
      />
      <div className="account-data-grid">
        <PrivacyChoices locale={locale} preview={preview} />
        <section>
          <div>
            <h2>{fa ? 'یک نسخه از داده‌هایت' : 'A copy of your data'}</h2>
            <p>{fa ? 'پاسخ‌ها، برنامه‌ها و همه‌ی ثبت‌ها در یک فایل JSON' : 'Answers, plans and everything you logged, in one JSON file'}</p>
          </div>
          <Button disabled={!online || exportStatus === 'pending'} loading={exportStatus === 'pending'} onClick={() => void requestExport()} variant="secondary">
            <Download size={17} />{exportStatus === 'pending' ? (fa ? 'در حال ساخت' : 'Preparing') : fa ? 'ساخت فایل' : 'Prepare the file'}
          </Button>
        </section>
        <section>
          <div>
            <h2>{fa ? 'حذف حساب' : 'Delete the account'}</h2>
            <p>{fa ? 'حساب و همه‌ی داده‌ها برای همیشه پاک می‌شود' : 'The account and all its data are removed for good'}</p>
          </div>
          <Button disabled={!online} onClick={() => { setDeleteOpen(true); setDeleteStatus('review') }} variant="secondary"><Trash2 size={17} />{fa ? 'حذف حساب' : 'Delete account'}</Button>
        </section>
      </div>
      <div className="account-export-states">
        {exportStatus === 'pending' ? <ContentCard className="account-state-card"><StatusPill>{fa ? 'در حال ساخت' : 'Preparing'}</StatusPill><p>{fa ? 'چند لحظه صبر کن؛ فایل همین‌جا می‌آید' : 'One moment; the file appears here'}</p></ContentCard> : null}
        {exportStatus === 'ready' ? <ContentCard className="account-state-card"><StatusPill tone="success">{fa ? 'آماده' : 'Ready'}</StatusPill><h3>{fa ? 'لینک تا ۲۴ ساعت معتبر است' : 'Link valid for 24 hours'}</h3><Button onClick={downloadReady}><Download size={17} />{fa ? 'دریافت فایل' : 'Download archive'}</Button></ContentCard> : null}
        {exportStatus === 'expired' ? <ContentCard className="account-state-card"><StatusPill tone="neutral">{fa ? 'منقضی شده' : 'Expired'}</StatusPill><p>{fa ? 'فایل قبلی منقضی شده است' : 'The previous file has expired'}</p><Button onClick={() => void requestExport()} variant="secondary">{fa ? 'ساخت لینک تازه' : 'Create a new link'}</Button></ContentCard> : null}
        {exportStatus === 'failed' ? <ContentCard className="account-state-card"><StatusPill tone="neutral">{fa ? 'ناموفق' : 'Failed'}</StatusPill><p>{error}</p><Button onClick={() => void requestExport()} variant="secondary">{fa ? 'تلاش دوباره' : 'Try again'}</Button></ContentCard> : null}
      </div>
      {deleteStatus === 'pending' ? <Notice>{fa ? 'حساب در حال حذف است' : 'The account is being deleted'}</Notice> : null}
      {deleteStatus === 'failed' ? <Notice tone="error">{error}</Notice> : null}
      {deleteOpen ? <ModalShell className="delete-account-dialog" labelId="delete-account-title" material="content" onClose={dismissDelete} ref={modalRef}>
        <header><div><ShieldAlert size={22} /><h2 id="delete-account-title">{fa ? 'حذف حساب برگشت‌پذیر نیست' : 'Account deletion cannot be undone'}</h2></div><button aria-label={fa ? 'بستن' : 'Close'} onClick={closeDelete} type="button"><X size={20} /></button></header>
        <p>{fa ? 'اگر داده‌هایت را می‌خواهی، اول فایلش را بگیر. برای تایید، کلمه‌ی DELETE را بنویس.' : 'If you want your data, take the file first. Type DELETE to confirm.'}</p>
        <Input autoComplete="off" label="DELETE" onChange={(event) => setConfirmation(event.target.value)} value={confirmation} />
        <div className="delete-account-dialog__actions"><Button onClick={closeDelete} variant="secondary">{fa ? 'انصراف' : 'Cancel'}</Button><Button disabled={confirmation !== 'DELETE'} loading={deleteStatus === 'pending'} onClick={() => void removeAccount()} variant="danger"><Trash2 size={17} />{fa ? 'حذف دایمی' : 'Delete permanently'}</Button></div>
      </ModalShell> : null}
    </Page>
  )
}
