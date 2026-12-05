const formatters = new Map()

/** Locale-aware number (`77,5` in French), up to `digits` decimals. */
export function formatNumber(value, locale = 'fr', digits = 2) {
  const key = `${locale}-${digits}`
  if (!formatters.has(key)) {
    formatters.set(key, new Intl.NumberFormat(locale === 'en' ? 'en' : 'fr', { maximumFractionDigits: digits }))
  }
  return formatters.get(key).format(Number(value) || 0)
}
