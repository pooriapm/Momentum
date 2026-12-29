import { useTranslation } from 'react-i18next'

interface OrbitMarkProps {
  size?: number
  animated?: boolean
  className?: string
}

export function OrbitMark({ size = 42, animated = false, className = '' }: OrbitMarkProps) {
  return (
    <svg
      aria-hidden="true"
      className={`orbit-mark ${animated ? 'orbit-mark--animated' : ''} ${className}`}
      height={size}
      viewBox="0 0 64 64"
      width={size}
    >
      <path
        className="orbit-mark__orbit"
        d="M50.7 15.4A24 24 0 1 1 18 11.8"
        fill="none"
        strokeLinecap="round"
        strokeWidth="3"
      />
      <circle className="orbit-mark__satellite" cx="50.7" cy="15.4" r="4" />
      <path
        d="m19.8 42.4 2.6-22.2 9.8 13.2 9.8-13.2 2.4 22.2h-6.1l-1-10.2-5.1 7-5.1-7-1.1 10.2Z"
        fill="currentColor"
      />
    </svg>
  )
}

export function BrandLockup({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation()
  return (
    <span className={`brand-lockup ${compact ? 'brand-lockup--compact' : ''}`}>
      <OrbitMark size={compact ? 32 : 40} />
      <span className="brand-lockup__type">
        <strong>Momentum</strong>
        {!compact ? <span>{t('common.brandTagline')}</span> : null}
      </span>
    </span>
  )
}
