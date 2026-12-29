import { MEMBERSHIP_PRODUCT_CODE, type GiftCampaignStatus } from '../entitlement/types'
import { giftCampaignFromUnknown } from '../entitlement/resolve'

export interface PricingContext {
  country: string
  source: 'manual' | 'edge_hint' | 'fallback'
  suggested_locale: 'fa-IR' | 'en-US'
  suggested_market: 'ir' | 'global'
  suggested_product_region?: 'ir' | 'intl'
  suggested_currency: 'IRR' | 'USD'
  suggested_payment_provider?: 'zarinpal' | 'stripe'
  suggested_cuisine_region: 'iran' | 'international'
  ai_service_available: boolean
  authoritative_for_checkout: false
  gift_campaign?: { status: 'available' | 'exhausted' | 'disabled' }
  prices: Array<{
    id: string
    product_code: string
    market: 'ir' | 'global'
    currency: 'IRR' | 'USD'
    billing_interval: 'month'
    amount_minor: number
    included_plan_generations: number
    metadata: Record<string, unknown>
  }>
}

export type MembershipPrice = PricingContext['prices'][number]

export function membershipPriceFromContext(context: PricingContext | null | undefined): MembershipPrice | null {
  return context?.prices.find((price) => price.product_code === MEMBERSHIP_PRODUCT_CODE && price.billing_interval === 'month') ?? null
}

export function giftCampaignFromContext(context: PricingContext | null | undefined): GiftCampaignStatus {
  const metadataStatus = membershipPriceFromContext(context)?.metadata.gift_campaign
  return giftCampaignFromUnknown(context?.gift_campaign?.status ?? metadataStatus)
}

export function formatPrice(amountMinor: number, currency: 'IRR' | 'USD', locale: 'fa' | 'en') {
  if (currency === 'IRR') {
    const toman = amountMinor / 10
    return `${new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US').format(toman)} ${locale === 'fa' ? 'تومان' : 'toman'}`
  }
  return new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(amountMinor / 100)
}
