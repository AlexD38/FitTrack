import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { enUS, fr } from 'date-fns/locale'

/** good / bad / neutral, from the sign of a change. */
export function toneOf(value) {
  if (!value) return 'neutral'
  return value > 0 ? 'good' : 'bad'
}

/** "+3", "−2" or "=". */
export function signed(n, nf) {
  if (n > 0) return `+${nf.format(n)}`
  if (n < 0) return `−${nf.format(Math.abs(n))}`
  return '='
}

export function dateLocaleOf(locale) {
  return locale === 'en' ? enUS : fr
}

/** "today", "yesterday", or a short date such as "Tue 1 Dec". */
export function dayLabel(iso, locale, t, today = new Date()) {
  const date = parseISO(iso)
  const days = differenceInCalendarDays(today, date)
  if (days === 0) return t('dashboard.today')
  if (days === 1) return t('dashboard.yesterday')
  return format(date, 'EEE d MMM', { locale: dateLocaleOf(locale) })
}

/** A best set (trend or record) with its unit: "105 kg", "12 reps", "BW +10 kg". */
export function liftText(item, value, nf, t) {
  if (item.metric === 'reps') return `${nf.format(value)} ${t('common.reps')}`
  return item.bodyweight ? `${t('journal.bodyweight')} +${nf.format(value)} kg` : `${nf.format(value)} kg`
}

/** An unsigned amount in the lift's unit: "5 kg", "2 reps". */
export function liftAmount(item, value, nf, t) {
  return item.metric === 'reps' ? `${nf.format(value)} ${t('common.reps')}` : `${nf.format(value)} kg`
}

/** A signed change in the lift's unit: "+5 kg", "−2 reps", "=". */
export function liftDelta(item, delta, nf, t) {
  if (!delta) return '='
  return `${signed(delta, nf)}${item.metric === 'reps' ? ` ${t('common.reps')}` : ' kg'}`
}

/** "1 séance" / "3 séances" from a `<key>` and `<key>One` pair of strings. */
export function countText(t, key, n) {
  return n === 1 ? t(`dashboard.${key}One`) : t(`dashboard.${key}`).replace('{n}', n)
}
