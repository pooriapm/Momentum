import type { LocalizedText, MealSlot, MomentumPlanView, WorkoutBlock } from './types'

function demoIsoDate(offset: number) {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** The sample opens on its eleventh day, so there is a past to look back on and a month still ahead. */
const DEMO_TODAY = 10
const DEMO_TRAINING_DAYS = [2, 4, 6, 9, 11, 13, 16, 18, 20, 23, 25, 27, 30]
const demoDates = Array.from({ length: 30 }, (_, index) => demoIsoDate(index - DEMO_TODAY))

function demoDateLabel(offset: number): LocalizedText {
  const date = new Date(`${demoIsoDate(offset)}T12:00:00`)
  const options = { day: 'numeric', month: 'short' } as const
  return {
    fa: new Intl.DateTimeFormat('fa-IR-u-ca-persian', options).format(date),
    en: new Intl.DateTimeFormat('en-US', options).format(date),
  }
}
const demoTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

export const demoPlan: MomentumPlanView = {
  localDate: demoDates[DEMO_TODAY],
  timezone: demoTimezone,
  contentLocale: 'fa',
  displayUnitSystem: 'metric',
  userName: { fa: 'آوا', en: 'Ava' },
  dateLabel: { fa: 'روز قدرت', en: 'Strength day' },
  monthlyPlanBrief: {
    fa: 'نمونه یک برنامه ماهانه ترکیبی تمرین و تغذیه با هدف‌های روزانه.',
    en: 'A sample monthly workout and nutrition plan with daily targets.',
  },
  adjustmentReason: {
    fa: 'روز تمرین است و کمی بیشتر از روز استراحت می‌خوری',
    en: 'A training day, so you eat a little more than on a rest day',
  },
  targets: { calories: 2180, protein: 148, carbs: 245, fat: 68 },
  targetStrategy: { fa: 'روز تمرین قدرتی', en: 'Strength training day' },
  meals: [
    {
      id: 'breakfast', label: { fa: 'صبحانه', en: 'Breakfast' }, time: '08:30', completionStatus: 'completed', options: [
        { id: 'eggs-flatbread', name: { fa: 'املت سبزیجات و نان سنگک', en: 'Vegetable omelet & flatbread' }, description: { fa: 'تخم‌مرغ، فلفل، قارچ، پنیر و یک‌چهارم سنگک', en: 'Eggs, peppers, mushrooms, cheese, and flatbread' }, nutrition: { calories: 430, protein: 28, carbs: 39, fat: 19 }, confidence: 'estimated', cookingMinutes: 12, ingredients: [{ name: { fa: 'تخم‌مرغ', en: 'Eggs' }, amount: 2, unit: 'piece' }, { name: { fa: 'فلفل و قارچ', en: 'Peppers and mushrooms' }, amount: 120, unit: 'g' }, { name: { fa: 'پنیر', en: 'Cheese' }, amount: 25, unit: 'g' }, { name: { fa: 'نان سنگک', en: 'Sangak flatbread' }, amount: 80, unit: 'g' }] },
        { id: 'oats', name: { fa: 'اوتمیل دارچینی و ماست', en: 'Cinnamon oats & yogurt' }, description: { fa: 'جو دوسر، ماست یونانی، موز و گردو', en: 'Oats, Greek yogurt, banana, and walnuts' }, nutrition: { calories: 445, protein: 25, carbs: 62, fat: 13 }, confidence: 'verified', cookingMinutes: 6, ingredients: [{ name: { fa: 'جو دوسر', en: 'Rolled oats' }, amount: 60, unit: 'g' }, { name: { fa: 'ماست یونانی', en: 'Greek yogurt' }, amount: 150, unit: 'g' }, { name: { fa: 'موز', en: 'Banana' }, amount: 1, unit: 'piece' }, { name: { fa: 'گردو', en: 'Walnuts' }, amount: 10, unit: 'g' }] },
        { id: 'toast', name: { fa: 'تست آووکادو و تخم‌مرغ', en: 'Avocado egg toast' }, description: { fa: 'نان سبوس‌دار، آووکادو، دو تخم‌مرغ', en: 'Wholegrain toast, avocado, and two eggs' }, nutrition: { calories: 420, protein: 24, carbs: 38, fat: 21 }, confidence: 'usda', cookingMinutes: 10, ingredients: [{ name: { fa: 'نان سبوس‌دار', en: 'Wholegrain bread' }, amount: 2, unit: 'slice' }, { name: { fa: 'آووکادو', en: 'Avocado' }, amount: 60, unit: 'g' }, { name: { fa: 'تخم‌مرغ', en: 'Eggs' }, amount: 2, unit: 'piece' }] },
      ],
    },
    {
      id: 'lunch', label: { fa: 'ناهار', en: 'Lunch' }, time: '13:30', options: [
        {
          id: 'saffron-chicken',
          name: { fa: 'مرغ زعفرانی، برنج و سالاد شیرازی', en: 'Saffron chicken, rice & Shirazi salad' },
          description: { fa: '۱۶۰ گرم مرغ، برنج باسماتی و سالاد با آب‌لیمو', en: '160 g chicken, basmati rice, and lemon-dressed salad' },
          nutrition: { calories: 620, protein: 48, carbs: 75, fat: 14 },
          confidence: 'estimated',
          confidenceLevel: 'medium',
          nutritionSource: 'model_estimate',
          cookingMinutes: 28,
          ingredients: [
            { name: { fa: 'سینه مرغ', en: 'Chicken breast' }, amount: 160, unit: 'g' },
            { name: { fa: 'برنج باسماتی پخته', en: 'Cooked basmati rice' }, amount: 180, unit: 'g' },
            { name: { fa: 'خیار و گوجه', en: 'Cucumber and tomato' }, amount: 180, unit: 'g' },
          ],
          recipe: {
            prepMinutes: 10,
            cookMinutes: 18,
            steps: [
              { fa: 'مرغ را با زعفران، آب‌لیمو و ادویه مزه‌دار کن.', en: 'Season the chicken with saffron, lemon, and spices.' },
              { fa: 'مرغ را در تابه داغ بپز تا مرکز آن کاملا پخته شود.', en: 'Cook in a hot pan until the center is fully cooked.' },
              { fa: 'کنار برنج و سالاد شیرازی سرو کن.', en: 'Serve with rice and Shirazi salad.' },
            ],
          },
        },
        { id: 'salmon-bowl', name: { fa: 'کاسه سالمون و سیب‌زمینی', en: 'Salmon potato bowl' }, description: { fa: 'سالمون، سیب‌زمینی تنوری، سبزی و سس ماست', en: 'Salmon, roasted potatoes, greens, and yogurt sauce' }, nutrition: { calories: 645, protein: 42, carbs: 63, fat: 25 }, confidence: 'usda', cookingMinutes: 25, ingredients: [{ name: { fa: 'سالمون', en: 'Salmon' }, amount: 150, unit: 'g' }, { name: { fa: 'سیب‌زمینی', en: 'Potatoes' }, amount: 250, unit: 'g' }, { name: { fa: 'سبزی برگ‌دار', en: 'Leafy greens' }, amount: 80, unit: 'g' }, { name: { fa: 'ماست یونانی', en: 'Greek yogurt' }, amount: 50, unit: 'g' }] },
        { id: 'lentil-beef', name: { fa: 'عدس‌پلو با گوشت کم‌چرب', en: 'Lentil rice with lean beef' }, description: { fa: 'عدس‌پلو، گوشت کم‌چرب، کشمش و سبزی خوردن', en: 'Lentil rice, lean beef, raisins, and fresh herbs' }, nutrition: { calories: 635, protein: 40, carbs: 82, fat: 17 }, confidence: 'estimated', cookingMinutes: 35, ingredients: [{ name: { fa: 'برنج باسماتی پخته', en: 'Cooked basmati rice' }, amount: 180, unit: 'g' }, { name: { fa: 'عدس پخته', en: 'Cooked lentils' }, amount: 100, unit: 'g' }, { name: { fa: 'گوشت کم‌چرب', en: 'Lean beef' }, amount: 100, unit: 'g' }, { name: { fa: 'کشمش', en: 'Raisins' }, amount: 15, unit: 'g' }] },
      ],
    },
    {
      id: 'snack', label: { fa: 'میان‌وعده', en: 'Snack' }, time: '17:00', options: [
        { id: 'yogurt', name: { fa: 'ماست یونانی و میوه', en: 'Greek yogurt & fruit' }, description: { fa: 'ماست یونانی، توت، کمی عسل و تخم کدو', en: 'Greek yogurt, berries, honey, and pumpkin seeds' }, nutrition: { calories: 265, protein: 21, carbs: 31, fat: 7 }, confidence: 'manufacturer', cookingMinutes: 3, ingredients: [{ name: { fa: 'ماست یونانی', en: 'Greek yogurt' }, amount: 200, unit: 'g' }, { name: { fa: 'توت‌فرنگی', en: 'Strawberries' }, amount: 100, unit: 'g' }, { name: { fa: 'عسل', en: 'Honey' }, amount: 1, unit: 'tsp' }, { name: { fa: 'تخم کدو', en: 'Pumpkin seeds' }, amount: 8, unit: 'g' }] },
        { id: 'smoothie', name: { fa: 'اسموتی پروتیین و موز', en: 'Banana protein smoothie' }, description: { fa: 'شیر، موز، پروتیین و دارچین', en: 'Milk, banana, protein, and cinnamon' }, nutrition: { calories: 290, protein: 27, carbs: 39, fat: 4 }, confidence: 'manufacturer', cookingMinutes: 4, ingredients: [{ name: { fa: 'شیر کم‌چرب', en: 'Low-fat milk' }, amount: 250, unit: 'ml' }, { name: { fa: 'موز', en: 'Banana' }, amount: 1, unit: 'piece' }, { name: { fa: 'پودر پروتیین', en: 'Protein powder' }, amount: 20, unit: 'g' }] },
      ],
    },
    {
      id: 'dinner', label: { fa: 'شام', en: 'Dinner' }, time: '20:30', options: [
        { id: 'turkey-wrap', name: { fa: 'رپ بوقلمون و سبزیجات', en: 'Turkey vegetable wrap' }, description: { fa: 'بوقلمون، نان سبوس‌دار، سبزیجات و سس ماست', en: 'Turkey, wholegrain wrap, vegetables, and yogurt sauce' }, nutrition: { calories: 510, protein: 43, carbs: 54, fat: 15 }, confidence: 'estimated', cookingMinutes: 15, ingredients: [{ name: { fa: 'سینه بوقلمون', en: 'Turkey breast' }, amount: 140, unit: 'g' }, { name: { fa: 'نان سبوس‌دار', en: 'Wholegrain bread' }, amount: 2, unit: 'slice' }, { name: { fa: 'خیار و گوجه', en: 'Cucumber and tomato' }, amount: 120, unit: 'g' }, { name: { fa: 'ماست یونانی', en: 'Greek yogurt' }, amount: 50, unit: 'g' }] },
        { id: 'herb-frittata', name: { fa: 'کوکوی سبزی پرپروتیین', en: 'High-protein herb frittata' }, description: { fa: 'سبزی، تخم‌مرغ، سفیده، گردو و ماست', en: 'Herbs, eggs, egg whites, walnuts, and yogurt' }, nutrition: { calories: 490, protein: 38, carbs: 31, fat: 24 }, confidence: 'estimated', cookingMinutes: 20, ingredients: [{ name: { fa: 'سبزی کوکو', en: 'Fresh herbs' }, amount: 150, unit: 'g' }, { name: { fa: 'تخم‌مرغ', en: 'Eggs' }, amount: 4, unit: 'piece' }, { name: { fa: 'گردو', en: 'Walnuts' }, amount: 10, unit: 'g' }, { name: { fa: 'ماست یونانی', en: 'Greek yogurt' }, amount: 80, unit: 'g' }] },
        { id: 'tofu-noodles', name: { fa: 'نودل سبزیجات و توفو', en: 'Tofu vegetable noodles' }, description: { fa: 'توفو، نودل برنج، سبزیجات و کنجد', en: 'Tofu, rice noodles, vegetables, and sesame' }, nutrition: { calories: 525, protein: 31, carbs: 68, fat: 16 }, confidence: 'usda', cookingMinutes: 18, ingredients: [{ name: { fa: 'توفو', en: 'Tofu' }, amount: 180, unit: 'g' }, { name: { fa: 'نودل برنج', en: 'Rice noodles' }, amount: 70, unit: 'g' }, { name: { fa: 'سبزی برگ‌دار', en: 'Leafy greens' }, amount: 100, unit: 'g' }, { name: { fa: 'کنجد', en: 'Sesame' }, amount: 8, unit: 'g' }] },
      ],
    },
  ],
  workout: {
    id: 'lower-strength', name: { fa: 'قدرت پایین‌تنه', en: 'Lower-body strength' }, focus: { fa: 'قدرت · تکنیک · میان‌تنه', en: 'Strength · technique · core' }, durationMinutes: 48, exercises: 6, intensity: 'moderate',
    exerciseItems: [
      { fa: 'اسکوات جام · ۴ × ۸', en: 'Goblet squat · 4 × 8' },
      { fa: 'ددلیفت رومانیایی · ۳ × ۱۰', en: 'Romanian deadlift · 3 × 10' },
      { fa: 'اسپلیت اسکوات · ۳ × ۸ هر پا', en: 'Split squat · 3 × 8/side' },
      { fa: 'هیپ تراست · ۳ × ۱۲', en: 'Hip thrust · 3 × 12' },
      { fa: 'پالوف پرس · ۳ × ۱۲', en: 'Pallof press · 3 × 12' },
      { fa: 'سردکردن تنفسی · ۴ دقیقه', en: 'Breathing cooldown · 4 min' },
    ],
    equipment: [
      { fa: 'دمبل ۱۲ کیلوگرمی', en: '12 kg dumbbell' },
      { fa: 'کش تمرینی', en: 'Resistance band' },
      { fa: 'نیمکت', en: 'Bench' },
    ],
    warmup: [{ fa: 'حرکت نرم و آماده‌سازی مفاصل · ۸ دقیقه', en: 'Mobility and joint preparation · 8 min' }],
    cooldown: [{ fa: 'تنفس و کشش ملایم · ۴ دقیقه', en: 'Breathing and gentle stretches · 4 min' }],
    exerciseDetails: [
      { key: 'goblet-squat', name: { fa: 'اسکوات جام', en: 'Goblet squat' }, sets: 4, reps: '8', restSeconds: 90, substitution: { fa: 'اسکوات با وزن بدن', en: 'Bodyweight squat' }, equipment: [{ fa: 'دمبل ۱۲ کیلوگرمی', en: '12 kg dumbbell' }], adaptation: { fa: 'اگر دمبل ۱۲ کیلوگرمی نداری، دامنه ۸ تا ۱۴ کیلوگرم یا نسخه وزن بدن را انتخاب کن.', en: 'If a 12 kg dumbbell is unavailable, choose 8–14 kg or the bodyweight version.' } },
      { key: 'romanian-deadlift', name: { fa: 'ددلیفت رومانیایی', en: 'Romanian deadlift' }, sets: 3, reps: '10', restSeconds: 90, substitution: { fa: 'پل باسن', en: 'Glute bridge' }, equipment: [{ fa: 'دمبل ۱۲ کیلوگرمی', en: '12 kg dumbbell' }] },
      { key: 'split-squat', name: { fa: 'اسپلیت اسکوات', en: 'Split squat' }, sets: 3, reps: '8/side', restSeconds: 75, substitution: { fa: 'لانج معکوس', en: 'Reverse lunge' } },
      { key: 'hip-thrust', name: { fa: 'هیپ تراست', en: 'Hip thrust' }, sets: 3, reps: '12', restSeconds: 75, substitution: { fa: 'پل باسن', en: 'Glute bridge' }, equipment: [{ fa: 'نیمکت', en: 'Bench' }] },
      { key: 'pallof-press', name: { fa: 'پالوف پرس', en: 'Pallof press' }, sets: 3, reps: '12', restSeconds: 60, substitution: { fa: 'پلانک', en: 'Plank' }, equipment: [{ fa: 'کش تمرینی', en: 'Resistance band' }] },
      { key: 'breathing-cooldown', name: { fa: 'سردکردن تنفسی', en: 'Breathing cooldown' }, sets: 1, reps: '4 min', restSeconds: 0, substitution: null },
    ],
  },
  water: { goalMl: 2500, loggedMl: 1000 },
  restaurantGuide: [
    {
      title: { fa: 'جوجه‌کباب با برنج و سالاد', en: 'Chicken kebab with rice and salad' },
      orderInstructions: [
        { fa: 'نصف برنج را بخور یا برنج کم بخواه.', en: 'Eat half the rice, or ask for a smaller portion.' },
        { fa: 'سالاد را بدون سس یا با سس کنار بخواه.', en: 'Ask for the salad without dressing, or with it on the side.' },
      ],
      calories: 680,
      protein: 48,
    },
  ],
  shoppingGroups: [
    { id: 'protein', name: { fa: 'پروتیین', en: 'Protein' }, items: [
      { fa: 'سینه مرغ · ۷۰۰ گرم', en: 'Chicken breast · 700 g' }, { fa: 'سالمون · ۳۲۰ گرم', en: 'Salmon · 320 g' }, { fa: 'تخم‌مرغ · ۱۲ عدد', en: 'Eggs · 12' }, { fa: 'ماست یونانی · ۹۰۰ گرم', en: 'Greek yogurt · 900 g' },
    ] },
    { id: 'produce', name: { fa: 'میوه و سبزی', en: 'Produce' }, items: [
      { fa: 'خیار · ۶ عدد', en: 'Cucumber · 6' }, { fa: 'گوجه · ۸ عدد', en: 'Tomato · 8' }, { fa: 'سبزی تازه · ۳ دسته', en: 'Fresh herbs · 3 bunches' }, { fa: 'موز · ۶ عدد', en: 'Banana · 6' },
    ] },
    { id: 'pantry', name: { fa: 'مواد خشک', en: 'Pantry' }, items: [
      { fa: 'برنج باسماتی · ۱ کیلو', en: 'Basmati rice · 1 kg' }, { fa: 'جو دوسر · ۵۰۰ گرم', en: 'Oats · 500 g' }, { fa: 'عدس · ۴۰۰ گرم', en: 'Lentils · 400 g' }, { fa: 'گردو · ۱۵۰ گرم', en: 'Walnuts · 150 g' },
    ] },
  ],
  progress: {
    currentWeight: 72.8, startWeight: 76.2, targetWeight: 69, weeklyAdherence: 86, readiness: 82, recovery: 76, recoveryScore: 4, streak: 10,
    loggedCalories: 430, sleepMinutes: 425, energyScore: 4,
    weeklySeries: [
      { week: 1, workoutsCompleted: 3, workoutsPlanned: 3, mealsCompleted: 23, mealsPlanned: 28, energy: 3.6, adherence: 84 },
      { week: 2, workoutsCompleted: 1, workoutsPlanned: 3, mealsCompleted: 12, mealsPlanned: 28, energy: 4, adherence: 86, partial: true },
    ],
    weightHistory: [
      { date: demoDateLabel(-38), weightKg: 76.2 },
      { date: demoDateLabel(-31), weightKg: 75.7 },
      { date: demoDateLabel(-24), weightKg: 75.1 },
      { date: demoDateLabel(-17), weightKg: 74.6 },
      { date: demoDateLabel(-10), weightKg: 73.7 },
      { date: demoDateLabel(-3), weightKg: 73.1 },
      { date: demoDateLabel(0), weightKg: 72.8 },
    ],
    entitlementLabel: { fa: 'عضویت Momentum', en: 'Momentum membership' },
    entitlementStatus: 'active',
    entitlementPeriodStart: `${demoIsoDate(-10)}T12:00:00Z`,
    entitlementPeriodEnd: `${demoIsoDate(19)}T12:00:00Z`,
    productRegion: 'intl',
    recentCheckIns: [
      { date: { fa: 'امروز', en: 'Today' }, score: 82, note: { fa: 'انرژی خوب', en: 'Good energy' }, weight: 72.8 },
      { date: { fa: 'دیروز', en: 'Yesterday' }, score: 74, note: { fa: 'خواب کوتاه', en: 'Short sleep' }, weight: 72.9 },
      { date: { fa: '۲ روز قبل', en: '2 days ago' }, score: 88, note: { fa: 'آماده', en: 'Ready' }, weight: 73 },
      { date: { fa: '۳ روز قبل', en: '3 days ago' }, score: 80, note: { fa: 'تمرین کامل', en: 'Full session' }, weight: 73.1 },
      { date: { fa: '۴ روز قبل', en: '4 days ago' }, score: 77, note: { fa: 'شروع هفته', en: 'Week started' }, weight: 73.3 },
    ],
  },
}

type DemoExercise = [key: string, fa: string, en: string, sets: number, reps: string, rest: number]

function demoWorkout(id: string, name: LocalizedText, durationMinutes: number, exercises: DemoExercise[], equipment: LocalizedText[]): WorkoutBlock {
  return {
    id, name, focus: name, durationMinutes, exercises: exercises.length, intensity: 'moderate', equipment,
    warmup: demoPlan.workout!.warmup,
    cooldown: demoPlan.workout!.cooldown,
    exerciseItems: exercises.map(([, fa, en]) => ({ fa, en })),
    exerciseDetails: exercises.map(([key, fa, en, sets, reps, restSeconds]) => ({ key, name: { fa, en }, sets, reps, restSeconds, substitution: null })),
  }
}

const demoDumbbell = { fa: 'دمبل', en: 'Dumbbells' }
const demoBench = { fa: 'نیمکت', en: 'Bench' }
const demoWorkouts = [
  demoPlan.workout!,
  demoWorkout('back-arms', { fa: 'پشت و بازو', en: 'Back and arms' }, 45, [
    ['dumbbell-row', 'زیربغل دمبل', 'Dumbbell row', 4, '10', 75],
    ['lat-pulldown', 'لت از جلو', 'Lat pulldown', 3, '12', 75],
    ['band-face-pull', 'فیس‌پول با کش', 'Band face pull', 3, '15', 45],
    ['hammer-curl', 'جلوبازو چکشی', 'Hammer curl', 3, '12', 60],
    ['plank', 'پلانک', 'Plank', 3, '30 s', 45],
  ], [demoDumbbell, { fa: 'سیم‌کش', en: 'Cable machine' }, { fa: 'کش تمرینی', en: 'Resistance band' }]),
  demoWorkout('chest-shoulders', { fa: 'سینه و سرشانه', en: 'Chest and shoulders' }, 42, [
    ['dumbbell-bench-press', 'پرس سینه دمبل', 'Dumbbell bench press', 4, '8', 90],
    ['dumbbell-shoulder-press', 'پرس سرشانه دمبل', 'Dumbbell shoulder press', 3, '10', 75],
    ['lateral-raise', 'نشر از جانب', 'Lateral raise', 3, '12', 60],
    ['overhead-triceps-extension', 'پشت‌بازو دمبل از پشت سر', 'Overhead triceps extension', 3, '12', 60],
  ], [demoDumbbell, demoBench]),
]

/** The same dishes come round again, but not every day opens with the same one. */
function demoMeals(offset: number): MealSlot[] {
  if (offset === 0) return demoPlan.meals
  return demoPlan.meals.map((slot) => {
    const from = ((offset % slot.options.length) + slot.options.length) % slot.options.length
    return { ...slot, completionStatus: offset < 0 ? 'completed' : 'planned', options: [...slot.options.slice(from), ...slot.options.slice(0, from)] }
  })
}

demoPlan.days = demoDates.map((localDate, index) => {
  const session = DEMO_TRAINING_DAYS.indexOf(index + 1)
  const training = session >= 0
  const toToday = session - DEMO_TRAINING_DAYS.indexOf(DEMO_TODAY + 1)
  const workout = training ? demoWorkouts[((toToday % demoWorkouts.length) + demoWorkouts.length) % demoWorkouts.length]! : null
  return {
    localDate,
    dateLabel: workout ? workout.name : { fa: 'روز استراحت', en: 'Rest day' },
    adjustmentReason: training
      ? demoPlan.adjustmentReason
      : { fa: 'روز استراحت است و پروتیین مثل روزهای تمرین می‌ماند', en: 'A rest day. Protein stays the same as on training days' },
    targets: training ? demoPlan.targets : { calories: 1930, protein: 145, carbs: 195, fat: 64 },
    targetStrategy: training ? { fa: 'روز تمرین', en: 'Training day' } : { fa: 'روز استراحت', en: 'Rest day' },
    meals: demoMeals(index - DEMO_TODAY),
    workout,
  }
})

demoPlan.version = {
  id: 'demo-plan-v2',
  label: 'v2',
  cycle: 2,
  validFrom: demoDates[0],
  validTo: demoDates[29],
  readyAt: `${demoDates[0]}T08:42:00.000Z`,
  source: { fa: 'چرخه دوم تاییدشده', en: 'Confirmed second cycle' },
  active: true,
  changes: [
    { label: { fa: 'تمرین‌ها از ۲ به ۳ روز افزایش یافت', en: 'Training increased from 2 to 3 days' }, detail: { fa: 'بر اساس پایبندی و زمان اعلام‌شده دوره قبل', en: 'Based on prior adherence and confirmed availability' } },
    { label: { fa: 'زمان هر جلسه با هدف ۴۸ دقیقه هماهنگ شد', en: 'Session duration aligned to 48 minutes' }, detail: { fa: 'تغییر صریح کاربر پیش از درخواست', en: 'Explicit user change before the request' } },
    { label: { fa: 'گزینه‌های ناهار بیشتر شد', en: 'More lunch options' }, detail: { fa: 'بدون تغییر در حساسیت‌ها', en: 'Allergy constraints unchanged' } },
  ],
}

demoPlan.history = [
  demoPlan.version,
  {
    id: 'demo-plan-v1',
    label: 'v1',
    cycle: 1,
    validFrom: demoIsoDate(-DEMO_TODAY - 30),
    validTo: demoIsoDate(-DEMO_TODAY - 1),
    source: { fa: 'چرخه اول · هدیه برنامه', en: 'First cycle · gifted plan' },
    active: false,
    changes: [],
  },
]
