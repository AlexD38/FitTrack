import { useState } from 'react'
import { BottomSheet } from './BottomSheet'
import { NumberStepper } from './NumberStepper'
import { useLocale } from '../contexts/LocaleContext'
import { BAR_WEIGHTS, platesPerSide } from '../lib/coach'
import { formatNumber } from '../lib/format'

const BAR_KEY = 'ft-plate-bar'

function readBar() {
  try {
    const raw = localStorage.getItem(BAR_KEY)
    // Number(null) is 0, which is a valid choice ("no bar"), so check for a saved value first.
    const saved = raw == null ? NaN : Number(raw)
    return BAR_WEIGHTS.includes(saved) ? saved : 20
  } catch {
    return 20
  }
}

/** Plate sizes get their own height so the loaded bar reads at a glance. */
const PLATE_HEIGHT = { 25: 100, 20: 92, 15: 82, 10: 70, 5: 56, 2.5: 44, 1.25: 36 }

/** Which plates go on each side of the bar for a target load. */
export function PlateCalculatorSheet({ open, onClose, initialWeight = 60, title }) {
  const { t, locale } = useLocale()
  const [target, setTarget] = useState(initialWeight)
  const [bar, setBar] = useState(readBar)
  const [prevInitial, setPrevInitial] = useState(initialWeight)

  // Reopening from another set starts from that set's weight.
  if (initialWeight !== prevInitial) {
    setPrevInitial(initialWeight)
    setTarget(initialWeight)
  }

  const chooseBar = (value) => {
    setBar(value)
    try {
      localStorage.setItem(BAR_KEY, String(value))
    } catch {
      /* ignore */
    }
  }

  const { plates, remainder, belowBar } = platesPerSide(target, bar)
  const kg = (n) => `${formatNumber(n, locale)} ${t('common.kg')}`

  return (
    <BottomSheet open={open} onClose={onClose} title={title ?? t('plates.title')}>
      <div className="ft-plates">
        <div className="ft-plates__target">
          <span className="ft-field__label">{t('plates.target')}</span>
          <NumberStepper
            value={target}
            onChange={(v) => setTarget(Number(v) || 0)}
            step={2.5}
            min={0}
            max={500}
            ariaLabel={t('plates.target')}
          />
        </div>

        <div className="ft-plates__bars" role="radiogroup" aria-label={t('plates.bar')}>
          <span className="ft-field__label">{t('plates.bar')}</span>
          <div className="ft-plates__bar-chips">
            {BAR_WEIGHTS.map((w) => (
              <button
                key={w}
                type="button"
                role="radio"
                aria-checked={bar === w}
                className={`ft-chip${bar === w ? ' ft-chip--active' : ''}`}
                onClick={() => chooseBar(w)}
              >
                {w === 0 ? t('plates.noBar') : kg(w)}
              </button>
            ))}
          </div>
        </div>

        <div className="ft-plates__visual" aria-hidden="true">
          <span className="ft-plates__sleeve" />
          {plates.map((p, i) => (
            <span
              key={i}
              className={`ft-plates__plate ft-plates__plate--${String(p).replace('.', '-')}`}
              style={{ height: `${PLATE_HEIGHT[p] ?? 40}px` }}
            >
              {formatNumber(p, locale)}
            </span>
          ))}
          <span className="ft-plates__collar" />
        </div>

        <p className="ft-plates__summary">
          {belowBar
            ? t('plates.belowBar').replace('{bar}', kg(bar))
            : plates.length
              ? `${t('plates.perSide')} : ${plates.map((p) => formatNumber(p, locale)).join(' + ')}`
              : t('plates.emptyBar')}
        </p>
        {remainder > 0 && !belowBar && (
          <p className="ft-plates__remainder">
            {t('plates.remainder').replace('{kg}', kg(remainder))}
          </p>
        )}
      </div>
    </BottomSheet>
  )
}
