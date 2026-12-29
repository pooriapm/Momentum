import type { LocalizedText } from './types'

/** Names from the equipment catalogue; plans store only its ids. */
const EQUIPMENT: Record<string, LocalizedText> = {
  'ab-wheel': { fa: 'چرخ شکم', en: 'Ab wheel' },
  'barbell': { fa: 'هالتر', en: 'Barbell' },
  'battle-rope': { fa: 'طناب بتل', en: 'Battle rope' },
  'bench': { fa: 'نیمکت', en: 'Bench' },
  'bodyweight': { fa: 'وزن بدن', en: 'Bodyweight' },
  'box': { fa: 'جعبه یا سکو', en: 'Plyo box or step' },
  'cable': { fa: 'سیم‌کش', en: 'Cable machine' },
  'chair': { fa: 'صندلی', en: 'Chair' },
  'dip-bars': { fa: 'پارالل', en: 'Dip bars' },
  'dumbbells': { fa: 'دمبل', en: 'Dumbbells' },
  'elliptical': { fa: 'الپتیکال', en: 'Elliptical' },
  'foam-roller': { fa: 'فوم رولر', en: 'Foam roller' },
  'gymnastic-rings': { fa: 'حلقه ژیمناستیک', en: 'Gymnastic rings' },
  'jump-rope': { fa: 'طناب ورزشی', en: 'Jump rope' },
  'kettlebell': { fa: 'کتل‌بل', en: 'Kettlebell' },
  'landmine': { fa: 'لندماین', en: 'Landmine' },
  'machine': { fa: 'دستگاه', en: 'Gym machine' },
  'medicine-ball': { fa: 'توپ طبی', en: 'Medicine ball' },
  'pool': { fa: 'استخر', en: 'Swimming pool' },
  'pull-up-bar': { fa: 'میله بارفیکس', en: 'Pull-up bar' },
  'resistance-band': { fa: 'کش مقاومتی', en: 'Resistance band' },
  'rowing-machine': { fa: 'دستگاه روئینگ', en: 'Rowing machine' },
  'sandbag': { fa: 'کیسه شن', en: 'Sandbag' },
  'ski-erg': { fa: 'اسکی ارگ', en: 'Ski erg' },
  'sled': { fa: 'سورتمه', en: 'Sled' },
  'smith-machine': { fa: 'دستگاه اسمیت', en: 'Smith machine' },
  'squat-rack': { fa: 'رک', en: 'Squat rack' },
  'stair-machine': { fa: 'دستگاه پله', en: 'Stair machine' },
  'stationary-bike': { fa: 'دوچرخه ثابت', en: 'Stationary bike' },
  'treadmill': { fa: 'تردمیل', en: 'Treadmill' },
  'trx': { fa: 'TRX', en: 'Suspension trainer (TRX)' },
  'wall': { fa: 'دیوار', en: 'Wall' },
  'weight-plate': { fa: 'صفحه وزنه', en: 'Weight plate' },
  'yoga-mat': { fa: 'مت یوگا', en: 'Yoga mat' },
}

export function equipmentName(value: string): LocalizedText {
  const slug = /^equipment:([a-z0-9_-]+)@v\d+$/.exec(value)?.[1]
  if (!slug) return { fa: value, en: value }
  const words = slug.replaceAll('-', ' ')
  return EQUIPMENT[slug] ?? { fa: words, en: words }
}

/** Timed work is stored as one rep with its length in the note: "1" and "30 s". */
export function exerciseReps(exercise: { reps: string; intensity_note: string | null }): string {
  return exercise.reps === '1' && /^\d+ (?:s|min|ثانیه|دقیقه)$/.test(exercise.intensity_note ?? '')
    ? exercise.intensity_note!
    : exercise.reps
}
