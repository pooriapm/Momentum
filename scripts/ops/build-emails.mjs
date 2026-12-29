// Builds the account emails into supabase/templates. The hosted project keeps its own copy:
// paste each file and its subject into Supabase, Authentication > Emails.
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const EN = '{{ if and .Data (eq (printf "%v" .Data.locale) "en-US") }}'
/** Persian unless the account was made on the English site. */
const both = ({ fa, en }) => `${EN}${en}{{ else }}${fa}{{ end }}`
const FONT = "font-family:Vazirmatn,'Segoe UI',Tahoma,Arial,sans-serif;"

/** Day one of the month: the line the app draws, with today in saffron. */
function monthLine() {
  const training = new Set([2, 4, 6, 9, 11, 13, 16, 18, 20, 23, 25, 27, 30])
  const strokes = Array.from({ length: 30 }, (_, index) => {
    const day = index + 1
    const height = day === 1 ? 32 : training.has(day) ? 22 : 12
    return `<td valign="bottom" style="padding:0;font-size:0;line-height:0;"><div style="width:4px;height:${height}px;border-radius:2px;background:${day === 1 ? '#f0a93b' : '#d3ccbf'};"></div></td>`
  }).join('')
  return `<tr><td style="padding:0 0 32px;"><table role="presentation" aria-hidden="true" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${strokes}</tr></table></td></tr>`
}

function page({ title, lead, action, notes, line }) {
  const p = (html, style) => `<tr><td style="${FONT}${style}">${html}</td></tr>`
  const button = action ? `<tr><td style="padding:0 0 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#f0a93b" style="border-radius:14px;"><a href="{{ .ConfirmationURL }}" target="_blank" style="${FONT}display:block;padding:15px 24px;border-radius:14px;color:#1c1a17;font-size:16px;line-height:24px;font-weight:600;text-decoration:none;">${both(action)}</a></td></tr></table></td></tr>` : ''
  return `<!DOCTYPE html>
<html lang="${EN}en{{ else }}fa{{ end }}" dir="${EN}ltr{{ else }}rtl{{ end }}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${both(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f1eb;">
<div style="display:none;max-height:0;overflow:hidden;">${both(lead)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4f1eb" dir="${EN}ltr{{ else }}rtl{{ end }}">
<tr><td align="center" style="padding:40px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:440px;text-align:${EN}left{{ else }}right{{ end }};">
<tr><td style="padding:0 0 40px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:0;"><img src="https://momentumfit.ir/brand/email-mark.png" width="40" height="40" alt="" style="display:block;border:0;"></td><td style="${FONT}padding:0 12px;color:#1c1a17;font-size:17px;font-weight:600;">Momentum</td></tr></table></td></tr>
${line ? `${monthLine()}\n` : ''}${p(both(title), 'padding:0 0 12px;color:#1c1a17;font-size:28px;line-height:1.5;font-weight:600;')}
${p(both(lead), 'padding:0 0 28px;color:#1c1a17;font-size:16px;line-height:1.9;')}
${button}
${p(both(notes), 'padding:0 0 28px;color:#5e5951;font-size:14px;line-height:1.9;')}
${action ? `${p(`${both({ fa: 'اگر دکمه باز نشد، این آدرس را در مرورگر باز کن:', en: 'If the button does not open, use this address in your browser:' })}<br><a href="{{ .ConfirmationURL }}" dir="ltr" style="color:#8a4f00;font-size:12px;line-height:1.7;word-break:break-all;">{{ .ConfirmationURL }}</a>`, 'padding:0 0 28px;color:#5e5951;font-size:13px;line-height:1.9;')}\n` : ''}${p(both({ fa: 'هر روز منظم، هر ماه جلوتر', en: 'Steady days, stronger months' }), 'padding:20px 0 0;border-top:1px solid #ddd6c9;color:#6b655c;font-size:13px;line-height:1.8;')}
</table>
</td></tr>
</table>
</body>
</html>
`
}

const emails = {
  confirmation: {
    subject: { fa: 'ایمیلت را تایید کن', en: 'Confirm your email' },
    line: true,
    title: { fa: 'یک قدم تا روز اول', en: 'One step to day one' },
    lead: { fa: 'ایمیلت را تایید کن تا حسابت فعال شود و برنامه‌ی این ماه را بسازی.', en: 'Confirm your email to open your account and build this month’s plan.' },
    action: { fa: 'تایید ایمیل', en: 'Confirm email' },
    notes: { fa: 'این لینک یک ساعت اعتبار دارد و یک بار کار می‌کند. اگر تو در Momentum حساب نساخته‌ای، این ایمیل را نادیده بگیر.', en: 'The link works once and lasts one hour. If you did not create a Momentum account, ignore this email.' },
  },
  recovery: {
    subject: { fa: 'بازیابی رمز عبور', en: 'Reset your password' },
    title: { fa: 'یک رمز تازه بساز', en: 'Create a new password' },
    lead: { fa: 'برای حسابت در Momentum درخواست بازیابی رمز رسیده. از اینجا رمز تازه را انتخاب کن.', en: 'We received a request to reset the password of your Momentum account. Choose a new one here.' },
    action: { fa: 'انتخاب رمز تازه', en: 'Choose a new password' },
    notes: { fa: 'این لینک یک ساعت اعتبار دارد و یک بار کار می‌کند. اگر تو درخواست نداده‌ای، کاری لازم نیست؛ رمز فعلی‌ات عوض نمی‌شود.', en: 'The link works once and lasts one hour. If you did not ask for this, do nothing. Your current password stays the same.' },
  },
  password_changed: {
    subject: { fa: 'رمز عبورت عوض شد', en: 'Your password was changed' },
    title: { fa: 'رمز عبورت عوض شد', en: 'Your password was changed' },
    lead: { fa: 'از این به بعد با رمز تازه وارد Momentum شو.', en: 'Use your new password the next time you sign in to Momentum.' },
    notes: { fa: 'اگر این کار را تو نکرده‌ای، همین حالا در صفحه‌ی ورود Momentum گزینه‌ی «رمز عبور را فراموش کرده‌ام» را بزن و رمز را عوض کن.', en: 'If this was not you, open the Momentum sign-in page now, choose “Forgot password?” and set a new one.' },
  },
}

const target = fileURLToPath(new URL('../../supabase/templates/', import.meta.url))
mkdirSync(target, { recursive: true })
for (const [name, email] of Object.entries(emails)) {
  writeFileSync(`${target}${name}.html`, page(email))
  console.log(`${name}.html  subject: ${both(email.subject)}`)
}
