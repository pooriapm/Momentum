import { TriangleAlert, X } from 'lucide-react'
import type { AppLocale } from '../../platform/i18n/catalog'
import type { MealChoice } from '../data/types'
import { formatEnergy, formatGrams, formatNumber, unitLabel } from '../lib/format'
import { ModalShell } from './ModalShell'
import { useModalDismiss } from './use-modal-dismiss'
import { Notice } from '../ui/feedback'

function sourceText(choice: MealChoice, fa: boolean) {
  if (choice.confidence === 'manufacturer') return fa ? 'عددها از روی برچسب غذا است' : 'Figures come from the food label'
  if (choice.confidence === 'usda' || choice.confidence === 'verified') return fa ? 'عددها از جدول مواد غذایی است' : 'Figures come from food composition tables'
  return fa ? 'عددها تقریبی است' : 'Figures are estimates'
}

/** One dish: what goes in it and how it is made. */
export function MealDetailSheet({ choice, mealLabel, locale, onClose: onDismiss, alternatives = [] }: {
  choice: MealChoice
  mealLabel: string
  locale: AppLocale
  onClose: () => void
  alternatives?: MealChoice[]
}) {
  const { modalRef, onClose } = useModalDismiss(onDismiss)
  const fa = locale === 'fa'
  const others = alternatives.filter((item) => item.id !== choice.id)
  return (
    <ModalShell className="meal-detail-sheet" labelId="meal-detail-title" material="content" onClose={onDismiss} ref={modalRef}>
      <section>
        <header>
          <div><p className="orbit-eyebrow">{mealLabel}</p><h2 id="meal-detail-title">{choice.name[locale]}</h2></div>
          <button aria-label={fa ? 'بستن' : 'Close'} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <div className="meal-detail-sheet__facts">
          <p>
            <span>{formatEnergy(choice.nutrition.calories, locale)}</span>
            <span>{formatGrams(choice.nutrition.protein, locale)} {fa ? 'پروتیین' : 'protein'}</span>
            <span>{formatGrams(choice.nutrition.carbs, locale)} {fa ? 'کربوهیدرات' : 'carbs'}</span>
            <span>{formatGrams(choice.nutrition.fat, locale)} {fa ? 'چربی' : 'fat'}</span>
            {choice.cookingMinutes ? <span>{fa ? `${formatNumber(choice.cookingMinutes, locale)} دقیقه پخت` : `${choice.cookingMinutes} min to cook`}</span> : null}
          </p>
          <small>{sourceText(choice, fa)}</small>
        </div>
        {choice.warnings?.length ? <Notice live={false} tone="warning"><TriangleAlert size={18} /><div>{choice.warnings.map((warning) => <p key={warning.en}>{warning[locale]}</p>)}</div></Notice> : null}
        {choice.ingredients?.length
          ? <section><h3>{fa ? 'مواد لازم' : 'Ingredients'}</h3><ul className="meal-detail-sheet__ingredients">{choice.ingredients.map((item, index) => <li key={`${item.name.en}-${index}`}><span>{item.name[locale]}</span><strong>{formatNumber(item.amount, locale)} {unitLabel(item.unit, locale)}</strong></li>)}</ul></section>
          : <p className="meal-detail-sheet__description">{choice.description[locale]}</p>}
        {choice.recipe ? (
          <section><h3>{fa ? 'طرز تهیه' : 'Recipe'}</h3><ol className="meal-detail-sheet__steps">{choice.recipe.steps.map((step, index) => <li key={`${step.en}-${index}`}><span>{formatNumber(index + 1, locale)}</span><p>{step[locale]}</p></li>)}</ol></section>
        ) : null}
        {others.length ? (
          <section>
            <h3>{fa ? 'به جایش می‌شود این‌ها را خورد' : 'You can have one of these instead'}</h3>
            <ul className="meal-detail-sheet__ingredients">
              {others.map((option) => <li key={option.id}><span>{option.name[locale]}</span><strong>{formatEnergy(option.nutrition.calories, locale)}</strong></li>)}
            </ul>
          </section>
        ) : null}
      </section>
    </ModalShell>
  )
}
