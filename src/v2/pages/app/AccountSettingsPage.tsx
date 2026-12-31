import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "wouter";
import type { AppLocale } from "../../../platform/i18n/catalog";
import { useOnlineStatus } from "../../../platform/pwa/network";
import { sanitizeLocalizedNumberInput, showNumberInput } from "../../../lib/numbers/localized-number";
import {
  accountSettingsUpdateSchema,
  type AccountSettings,
  type AccountSettingsUpdate,
} from "../../settings/contracts";
import { loadAccountSettings, updateAccountSettings } from "../../settings/repository";
import {
  centimetersToInches,
  inchesToCentimeters,
  kilogramsToPounds,
  poundsToKilograms,
  resolveUnitSystem,
  roundMeasurement,
} from "../../settings/measurement-system";
import { ALLERGEN_CATALOG, UNMAPPED_ALLERGEN } from "../../onboarding/schema";
import { localizedPath } from "../../router/route-utils";
import { ChoiceField, MultiChoiceField } from "../../ui/ChoiceField";
import { Input, Select, Textarea } from "../../ui/FormControls";
import { LocalizedTimePicker } from "../../ui/LocalizedTimePicker";
import { Button } from "../../ui/primitives";
import { Page, PageHeader } from "../../ui/layout";
import { Notice } from "../../ui/feedback";
import "../../../styles/me.css";

const weekdays = [
  { value: 0, fa: "یکشنبه", en: "Sunday" },
  { value: 1, fa: "دوشنبه", en: "Monday" },
  { value: 2, fa: "سه‌شنبه", en: "Tuesday" },
  { value: 3, fa: "چهارشنبه", en: "Wednesday" },
  { value: 4, fa: "پنجشنبه", en: "Thursday" },
  { value: 5, fa: "جمعه", en: "Friday" },
  { value: 6, fa: "شنبه", en: "Saturday" },
] as const;

/** The sample account: an Iranian one in Persian, an American one in English. */
const previewSettings = (fa: boolean): AccountSettings => ({
  profile: {
    display_name: fa ? "آوا" : "Ava",
    date_of_birth: "1992-04-12",
    sex: "prefer_not_to_say",
    height_cm: 170,
    locale: fa ? "fa-IR" : "en-US",
    timezone: "Asia/Tehran",
    unit_system: "auto",
    product_region: fa ? "ir" : "intl",
    country_code: fa ? "IR" : "US",
    pricing_market: fa ? "ir" : "global",
    health_data_consent_at: new Date().toISOString(),
    health_consent_version: "preview-health-v1",
    analytics_consent_at: null,
    analytics_consent_version: null,
    terms_version: "2026-08-01-alpha",
    privacy_version: "2026-08-01-alpha",
    payment_method_status: "not_collected",
  },
  goal: {
    goal_type: "fat_loss",
    custom_goal: null,
    start_weight_kg: 76.2,
    target_weight_kg: 69,
  },
  dietary: {
    dietary_pattern: "omnivore",
    favorite_foods: fa ? ["برنج", "مرغ"] : ["rice", "chicken"],
    allergies: [],
    available_equipment: fa ? ["دمبل"] : ["dumbbells"],
    work_schedule: fa ? "شنبه تا چهارشنبه، ۹ تا ۱۷" : "Weekdays 9–5",
    cuisine_region: fa ? "iran" : "international",
  },
  schedule: [
    {
      weekday: 1,
      activity_type: "strength",
      local_start_time: "18:30:00",
      duration_minutes: 60,
    },
  ],
});

function listText(values: string[], fa: boolean) {
  return values.join(fa ? "، " : ", ");
}
function parseList(value: string) {
  return [
    ...new Set(
      value
        .split(/[,،;؛\n]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

function initialForm(settings: AccountSettings): AccountSettingsUpdate {
  return {
    displayName: settings.profile.display_name,
    sex: ["female", "male", "other", "prefer_not_to_say"].includes(
      settings.profile.sex ?? "",
    )
      ? (settings.profile.sex as AccountSettingsUpdate["sex"])
      : "prefer_not_to_say",
    heightCm: settings.profile.height_cm ?? 170,
    locale: settings.profile.locale,
    unitSystem: settings.profile.unit_system,
    goalType: (settings.goal?.goal_type ??
      "maintenance") as AccountSettingsUpdate["goalType"],
    customGoal: settings.goal?.custom_goal ?? undefined,
    targetWeightKg:
      settings.goal?.target_weight_kg ?? settings.goal?.start_weight_kg ?? 70,
    dietaryPattern: settings.dietary?.dietary_pattern ?? "omnivore",
    favoriteFoods: settings.dietary?.favorite_foods ?? [],
    allergies: settings.dietary?.allergies ?? [],
    availableEquipment: settings.dietary?.available_equipment ?? [],
    workSchedule: settings.dietary?.work_schedule ?? "",
    cuisineRegion: settings.dietary?.cuisine_region ?? "international",
    schedule: settings.schedule.map((item) => ({
      weekday: item.weekday,
      activityType:
        item.activity_type as AccountSettingsUpdate["schedule"][number]["activityType"],
      localStartTime: (item.local_start_time ?? "18:00").slice(0, 5),
      durationMinutes: item.duration_minutes ?? 60,
    })),
  };
}

const knownAllergens: readonly string[] = ALLERGEN_CATALOG
  .map((option) => option.value)
  .filter((value) => value !== UNMAPPED_ALLERGEN);

/** A number that can be cleared and typed again, in either set of digits. */
function NumberInput({ label, locale, onChange, value }: {
  label: string;
  locale: AppLocale;
  onChange: (value: number) => void;
  value: number;
}) {
  const [text, setText] = useState(String(value));
  return (
    <Input
      inputMode="decimal"
      label={label}
      onChange={(event) => {
        const next = sanitizeLocalizedNumberInput(event.target.value, true, 3);
        setText(next);
        onChange(next ? Number(next) : Number.NaN);
      }}
      required
      type="text"
      value={showNumberInput(text, locale)}
    />
  );
}

/** The answers the next plan is built from. */
export function AccountSettingsPage({ locale, preview }: { locale: AppLocale; preview: boolean }) {
  const fa = locale === "fa";
  const [sample] = useState(() => previewSettings(fa));
  const query = useQuery({
    queryKey: ["account-settings"],
    queryFn: loadAccountSettings,
    enabled: !preview,
  });
  const settings = preview ? sample : query.data;
  const suffix = preview ? "?preview=1" : "";

  return (
    <Page name="account-settings">
      <PageHeader
        title={fa ? "پاسخ‌های من" : "My answers"}
        description={fa ? "برنامه‌ی بعدی از روی همین‌ها ساخته می‌شود. برنامه‌ی این ماه عوض نمی‌شود." : "Your next plan is built from these. This month’s plan stays as it is."}
        actions={<Link className="orbit-button orbit-button--secondary" href={`${localizedPath(locale, "/app/me")}${suffix}`}><ChevronLeft className="directional-icon" size={18} />{fa ? "حساب من" : "Back to Me"}</Link>}
      />
      {settings ? (
        <AnswersForm locale={locale} preview={preview} settings={settings} />
      ) : query.isError ? (
        <Notice action={<Button onClick={() => void query.refetch()} variant="secondary">{fa ? "دوباره امتحان کن" : "Try again"}</Button>} tone="error">
          {fa ? "پاسخ‌هایت باز نشد" : "Your answers did not load"}
        </Notice>
      ) : (
        <p role="status">{fa ? "در حال باز کردن…" : "Loading…"}</p>
      )}
    </Page>
  );
}

function AnswersForm({ locale, preview, settings }: { locale: AppLocale; preview: boolean; settings: AccountSettings }) {
  const { t } = useTranslation();
  const fa = locale === "fa";
  const online = useOnlineStatus();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(() => initialForm(settings));
  const [favoriteFoods, setFavoriteFoods] = useState(() => listText(form.favoriteFoods, fa));
  const [equipment, setEquipment] = useState(() => listText(form.availableEquipment, fa));
  const [otherAllergies, setOtherAllergies] = useState(() => listText(form.allergies.filter((item) => !knownAllergens.includes(item)), fa));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const payload: AccountSettingsUpdate = {
    ...form,
    favoriteFoods: parseList(favoriteFoods),
    availableEquipment: parseList(equipment),
    allergies: [...form.allergies.filter((item) => knownAllergens.includes(item)), ...parseList(otherAllergies)],
  };
  const signature = JSON.stringify(payload);
  const [baseline, setBaseline] = useState(signature);
  const changed = signature !== baseline;
  const us = resolveUnitSystem(form.unitSystem, settings.profile.country_code) === "us_customary";
  const firstWeekday = fa ? 6 : 1;
  const week = [...weekdays.slice(firstWeekday), ...weekdays.slice(0, firstWeekday)];

  function update<K extends keyof AccountSettingsUpdate>(key: K, value: AccountSettingsUpdate[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function chooseDays(days: string[]) {
    const last = form.schedule.at(-1);
    update("schedule", days.map(Number).sort((a, b) => a - b).map((weekday) =>
      form.schedule.find((item) => item.weekday === weekday) ?? {
        weekday,
        activityType: last?.activityType ?? ("strength" as const),
        localStartTime: last?.localStartTime ?? "18:00",
        durationMinutes: last?.durationMinutes ?? 60,
      }));
  }

  function updateDay(weekday: number, patch: Partial<AccountSettingsUpdate["schedule"][number]>) {
    update("schedule", form.schedule.map((item) => item.weekday === weekday ? { ...item, ...patch } : item));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError("");
    const parsed = accountSettingsUpdateSchema.safeParse(payload);
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      setError(field === "heightCm"
        ? (fa ? "قد را بین ۱۰۰ تا ۲۵۰ سانتی‌متر بنویس" : "Height must be between 100 and 250 cm")
        : field === "targetWeightKg"
          ? (fa ? "وزن هدف را بین ۳۵ تا ۳۵۰ کیلوگرم بنویس" : "Target weight must be between 35 and 350 kg")
          : field === "displayName"
            ? (fa ? "نامت را بنویس" : "Enter your name")
            : field === "customGoal"
              ? (fa ? "هدفت را بنویس" : "Describe your goal")
              : field === "schedule"
                ? (fa ? "مدت هر تمرین را بررسی کن" : "Check the length of each session")
                : (fa ? "یکی از پاسخ‌ها درست نیست" : "One of the answers is not valid"));
      return;
    }
    setSaving(true);
    try {
      if (!preview) await updateAccountSettings(parsed.data);
      setBaseline(signature);
      setSaved(true);
      if (!preview) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["account-settings"] }),
          queryClient.invalidateQueries({ queryKey: ["active-plan"] }),
        ]);
      }
    } catch {
      setError(fa ? "ذخیره نشد. اینترنت را بررسی کن و دوباره بزن." : "Not saved. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  const activityOptions = [
    { value: "strength", label: fa ? "قدرتی" : "Strength" },
    { value: "crossfit", label: fa ? "کراس‌فیت" : "CrossFit" },
    { value: "full_body", label: fa ? "ترکیبی" : "Full body" },
    { value: "cardio", label: fa ? "هوازی" : "Cardio" },
    { value: "walk", label: fa ? "پیاده‌روی" : "Walk" },
    { value: "mobility", label: fa ? "کششی" : "Mobility" },
    { value: "other", label: fa ? "چیز دیگر" : "Other" },
  ];

  return (
    <form className="account-settings-form" noValidate onSubmit={submit}>
      <section className="account-settings-section">
        <h2>{fa ? "درباره‌ی تو" : "About you"}</h2>
        <div className="account-settings-grid">
          <Input label={fa ? "نام" : "Name"} maxLength={120} onChange={(event) => update("displayName", event.target.value)} required value={form.displayName} />
          <NumberInput
            locale={locale}
            key={us ? "in" : "cm"}
            label={us ? (fa ? "قد (اینچ)" : "Height (in)") : (fa ? "قد (سانتی‌متر)" : "Height (cm)")}
            onChange={(value) => update("heightCm", us ? inchesToCentimeters(value) : value)}
            value={us ? roundMeasurement(centimetersToInches(form.heightCm)) : form.heightCm}
          />
        </div>
        <ChoiceField
          label={fa ? "جنسیت" : "Sex"}
          onChange={(value) => update("sex", value as AccountSettingsUpdate["sex"])}
          options={[
            { value: "female", label: fa ? "زن" : "Female" },
            { value: "male", label: fa ? "مرد" : "Male" },
            ...(form.sex === "other" ? [{ value: "other", label: fa ? "چیز دیگر" : "Other" }] : []),
            { value: "prefer_not_to_say", label: fa ? "نمی‌خواهم بگویم" : "Prefer not to say" },
          ]}
          value={form.sex}
        />
        <ChoiceField
          label={fa ? "برنامه به چه زبانی باشد؟" : "Language of the plan"}
          onChange={(value) => update("locale", value as AccountSettingsUpdate["locale"])}
          options={[{ value: "fa-IR", label: "فارسی" }, { value: "en-US", label: "English" }]}
          value={form.locale}
        />
        {!fa || form.unitSystem !== "auto" ? (
          <ChoiceField
            label={fa ? "واحد اندازه‌گیری" : "Units"}
            onChange={(value) => update("unitSystem", value as AccountSettingsUpdate["unitSystem"])}
            options={[
              { value: "auto", label: fa ? "بر اساس کشور" : "Match my country" },
              { value: "metric", label: fa ? "کیلوگرم و سانتی‌متر" : "Kilograms and centimetres" },
              { value: "us_customary", label: fa ? "پوند و اینچ" : "Pounds and inches" },
            ]}
            value={form.unitSystem}
          />
        ) : null}
      </section>

      <section className="account-settings-section">
        <h2>{fa ? "هدف" : "Goal"}</h2>
        <ChoiceField
          label={fa ? "می‌خواهی به کجا برسی؟" : "What are you after?"}
          onChange={(value) => update("goalType", value as AccountSettingsUpdate["goalType"])}
          options={[
            { value: "fat_loss", label: t("onboarding.loss") },
            { value: "muscle_gain", label: t("onboarding.gain") },
            { value: "maintenance", label: t("onboarding.maintain") },
            { value: "performance", label: fa ? "عملکرد بهتر" : "Perform better" },
            { value: "custom", label: fa ? "چیز دیگر" : "Something else" },
          ]}
          value={form.goalType}
        />
        {form.goalType === "custom" ? (
          <Textarea label={fa ? "هدفت را بنویس" : "Describe it"} maxLength={1000} onChange={(event) => update("customGoal", event.target.value)} required rows={2} value={form.customGoal ?? ""} />
        ) : null}
        {form.goalType !== "maintenance" ? (
          <NumberInput
            locale={locale}
            key={us ? "lb" : "kg"}
            label={us ? (fa ? "وزن هدف (پوند)" : "Target weight (lb)") : (fa ? "وزن هدف (کیلوگرم)" : "Target weight (kg)")}
            onChange={(value) => update("targetWeightKg", us ? poundsToKilograms(value) : value)}
            value={us ? roundMeasurement(kilogramsToPounds(form.targetWeightKg)) : form.targetWeightKg}
          />
        ) : null}
      </section>

      <section className="account-settings-section">
        <h2>{fa ? "غذا" : "Food"}</h2>
        <ChoiceField
          label={fa ? "چه می‌خوری؟" : "What do you eat?"}
          onChange={(value) => update("dietaryPattern", value)}
          options={[
            { value: "omnivore", label: t("onboarding.omnivore") },
            { value: "vegetarian", label: t("onboarding.vegetarian") },
            { value: "vegan", label: fa ? "وگان" : "Vegan" },
            { value: "pescatarian", label: fa ? "گیاهی با ماهی" : "Pescatarian" },
          ]}
          value={form.dietaryPattern}
        />
        <ChoiceField
          label={fa ? "بیشتر چه غذایی؟" : "Mostly which cuisine?"}
          onChange={(value) => update("cuisineRegion", value as AccountSettingsUpdate["cuisineRegion"])}
          options={[
            { value: "iran", label: fa ? "ایرانی" : "Iranian" },
            { value: "middle_east", label: fa ? "خاورمیانه" : "Middle Eastern" },
            { value: "international", label: fa ? "بین‌المللی" : "International" },
          ]}
          value={form.cuisineRegion}
        />
        <MultiChoiceField
          label={fa ? "به چه چیزی حساسیت داری؟" : "Are you allergic to anything?"}
          onChange={(values) => update("allergies", values)}
          options={ALLERGEN_CATALOG.filter((option) => option.value !== UNMAPPED_ALLERGEN).map((option) => ({ value: option.value, label: t(option.labelKey) }))}
          values={form.allergies.filter((item) => knownAllergens.includes(item))}
        />
        {otherAllergies || form.allergies.some((item) => !knownAllergens.includes(item)) ? (
          <Input label={fa ? "حساسیت‌های دیگر" : "Other allergies"} maxLength={1000} onChange={(event) => setOtherAllergies(event.target.value)} value={otherAllergies} />
        ) : null}
        <Textarea hint={fa ? "با ویرگول جدا کن" : "Separate with commas"} label={fa ? "غذاهایی که دوست داری" : "Foods you like"} maxLength={4000} onChange={(event) => setFavoriteFoods(event.target.value)} rows={2} value={favoriteFoods} />
      </section>

      <section className="account-settings-section">
        <h2>{fa ? "تمرین" : "Training"}</h2>
        <MultiChoiceField
          label={fa ? "کدام روزها تمرین می‌کنی؟" : "Which days do you train?"}
          noneLabel={fa ? "فعلا تمرین نمی‌کنم" : "Not training for now"}
          noneSelected={form.schedule.length === 0}
          onChange={chooseDays}
          onNone={() => update("schedule", [])}
          options={week.map((day) => ({ value: String(day.value), label: fa ? day.fa : day.en }))}
          values={form.schedule.map((item) => String(item.weekday))}
        />
        {form.schedule.length ? (
          <ul className="schedule-editor">
            {week.flatMap((day) => {
              const item = form.schedule.find((entry) => entry.weekday === day.value);
              return item ? [(
                <li key={day.value}>
                  <strong>{fa ? day.fa : day.en}</strong>
                  <div className="schedule-editor__fields">
                    <Select label={fa ? "نوع" : "Type"} onChange={(event) => updateDay(day.value, { activityType: event.target.value as typeof item.activityType })} value={item.activityType}>
                      {activityOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </Select>
                    <LocalizedTimePicker label={fa ? "شروع" : "Start"} locale={locale} onChange={(value) => updateDay(day.value, { localStartTime: value })} value={item.localStartTime} />
                    <NumberInput locale={locale} label={fa ? "دقیقه" : "Minutes"} onChange={(value) => updateDay(day.value, { durationMinutes: value })} value={item.durationMinutes} />
                  </div>
                </li>
              )] : [];
            })}
          </ul>
        ) : null}
        <Textarea hint={fa ? "با ویرگول جدا کن" : "Separate with commas"} label={fa ? "چه وسیله‌ای داری؟" : "What equipment do you have?"} maxLength={4000} onChange={(event) => setEquipment(event.target.value)} rows={2} value={equipment} />
        <Textarea label={fa ? "ساعت‌های کار" : "Working hours"} maxLength={1000} onChange={(event) => update("workSchedule", event.target.value)} rows={2} value={form.workSchedule} />
      </section>

      {changed || saving || error ? (
        <div className="account-settings-save">
          {error ? <p role="alert">{error}</p> : <p>{!preview && !online ? (fa ? "وصل که شدی ذخیره کن" : "Save when you are back online") : (fa ? "تغییرها ذخیره نشده" : "Unsaved changes")}</p>}
          <Button disabled={!preview && !online} loading={saving} type="submit">{fa ? "ذخیره" : "Save"}</Button>
        </div>
      ) : saved ? (
        <Notice action={<Link className="text-button" href={`${localizedPath(locale, "/app/build-plan")}${preview ? "?preview=1" : ""}`}>{fa ? "ساخت برنامه‌ی تازه" : "Build a new plan"}</Link>} tone="success">
          {fa ? "ذخیره شد و در برنامه‌ی بعدی می‌آید" : "Saved, and used in your next plan"}
        </Notice>
      ) : null}
    </form>
  );
}
