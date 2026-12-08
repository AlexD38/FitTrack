import { useEffect, useRef, useState } from 'react'
import { todayIsoDate } from '../lib/sessionStatus'
import { BottomSheet } from './BottomSheet'
import { Chip } from './Chip'
import { FaIcon } from './FaIcon'
import { useFitness } from '../contexts/FitnessContext'
import { useLocale } from '../contexts/LocaleContext'
import { useTheme } from '../contexts/ThemeContext'
import { uiIcons } from '../lib/icons'
import { DASHBOARD_LAYOUTS, dashboardLayoutOf, weeklyGoalOf } from '../lib/dashboard'

const LIVE_LAYOUTS = ['classic', 'focus', 'notebook']

/** Tiny wireframe of each live or dashboard layout, so the choice reads at a glance. */
function LayoutGlyph({ id }) {
  return (
    <svg className="ft-settings__layout-glyph" viewBox="0 0 36 48" aria-hidden="true">
      <rect x="1" y="1" width="34" height="46" rx="6" className="ft-glyph__frame" />
      {id === 'classic' && (
        <>
          <rect x="6" y="7" width="24" height="18" rx="3" className="ft-glyph__fill" />
          <rect x="6" y="28" width="24" height="5" rx="2" className="ft-glyph__line" />
          <rect x="6" y="36" width="24" height="5" rx="2" className="ft-glyph__line" />
        </>
      )}
      {id === 'focus' && (
        <>
          <rect x="6" y="7" width="16" height="3" rx="1.5" className="ft-glyph__line" />
          <rect x="6" y="14" width="24" height="18" rx="3" className="ft-glyph__fill" />
          <rect x="6" y="36" width="24" height="6" rx="3" className="ft-glyph__accent" />
        </>
      )}
      {id === 'notebook' && (
        <>
          {[7, 13, 19, 25, 31, 37].map((y) => (
            <rect key={y} x="6" y={y} width="24" height="3" rx="1.5" className={y === 25 ? 'ft-glyph__accent' : 'ft-glyph__line'} />
          ))}
        </>
      )}
      {id === 'week' && (
        <>
          {[6, 11, 16, 21, 26].map((x, i) => (
            <circle key={x} cx={x + 2} cy="9" r="2" className={i < 2 ? 'ft-glyph__accent' : 'ft-glyph__line'} />
          ))}
          <rect x="6" y="15" width="24" height="5" rx="2.5" className="ft-glyph__accent" />
          <rect x="6" y="23" width="7" height="7" rx="2" className="ft-glyph__fill" />
          <rect x="14.5" y="23" width="7" height="7" rx="2" className="ft-glyph__fill" />
          <rect x="23" y="23" width="7" height="7" rx="2" className="ft-glyph__fill" />
          <rect x="6" y="33" width="24" height="9" rx="2" className="ft-glyph__fill" />
        </>
      )}
      {id === 'bento' && (
        <>
          <rect x="6" y="6" width="24" height="9" rx="2" className="ft-glyph__accent" />
          <rect x="6" y="18" width="11" height="10" rx="2" className="ft-glyph__fill" />
          <rect x="19" y="18" width="11" height="10" rx="2" className="ft-glyph__fill" />
          <rect x="6" y="31" width="24" height="11" rx="2" className="ft-glyph__fill" />
        </>
      )}
      {id === 'story' && (
        <>
          <rect x="6" y="7" width="24" height="4" rx="2" className="ft-glyph__accent" />
          <rect x="6" y="14" width="17" height="4" rx="2" className="ft-glyph__accent" />
          {[24, 31, 38].map((y) => (
            <g key={y}>
              <circle cx="8" cy={y + 1.5} r="2" className="ft-glyph__line" />
              <rect x="12" y={y} width="18" height="4" rx="2" className="ft-glyph__fill" />
            </g>
          ))}
        </>
      )}
    </svg>
  )
}

const REST_OPTIONS = [60, 90, 105, 120, 150]
const WEEKLY_GOALS = [1, 2, 3, 4, 5, 6]

export function SettingsMenu({ open, onClose }) {
  const { settings, updateSettings, exportData, importData } = useFitness()
  const { t, locale, setLocale } = useLocale()
  const { theme, palette, setTheme, setPalette, palettes } = useTheme()
  const fileRef = useRef(null)
  const [dataMsg, setDataMsg] = useState('')
  const [undo, setUndo] = useState(null)
  const undoTimer = useRef(null)

  useEffect(() => {
    return () => {
      if (undoTimer.current) clearTimeout(undoTimer.current)
    }
  }, [])

  const flashUndo = (payload) => {
    if (undoTimer.current) clearTimeout(undoTimer.current)
    setUndo(payload)
    undoTimer.current = setTimeout(() => setUndo(null), 4000)
  }

  const handleTheme = (next) => {
    if (next === theme) return
    const prev = theme
    setTheme(next)
    flashUndo({
      kind: 'theme',
      prev,
      label: t('settings.themeChanged'),
    })
  }

  const handlePalette = (next) => {
    if (next === palette) return
    const prev = palette
    setPalette(next)
    flashUndo({
      kind: 'palette',
      prev,
      label: t('settings.paletteChanged'),
    })
  }

  const handleUndo = () => {
    if (!undo) return
    if (undo.kind === 'theme') setTheme(undo.prev)
    if (undo.kind === 'palette') setPalette(undo.prev)
    setUndo(null)
    if (undoTimer.current) clearTimeout(undoTimer.current)
  }

  const handleExport = () => {
    const json = exportData()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `fittrack-backup-${todayIsoDate()}.json`
    a.click()
    URL.revokeObjectURL(url)
    setDataMsg(t('data.exportOk'))
  }

  const handleImportClick = () => fileRef.current?.click()

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      importData(text)
      setDataMsg(t('data.importOk'))
    } catch {
      setDataMsg(t('data.importFail'))
    }
  }

  return (
    <BottomSheet open={open} onClose={onClose} title={t('common.settings')}>
      <div className="ft-settings">
        <div className="ft-settings__group">
          <p className="ft-settings__label">{t('common.language')}</p>
          <div className="ft-settings__options ft-settings__options--lg">
            <Chip active={locale === 'fr'} onClick={() => setLocale('fr')}>
              Français
            </Chip>
            <Chip active={locale === 'en'} onClick={() => setLocale('en')}>
              English
            </Chip>
          </div>
        </div>

        <div className="ft-settings__group">
          <p className="ft-settings__label">{t('common.theme')}</p>
          <div className="ft-theme-toggle" role="group" aria-label={t('common.theme')}>
            <button
              type="button"
              className={`ft-theme-toggle__btn${theme === 'dark' ? ' ft-theme-toggle__btn--active' : ''}`}
              onClick={() => handleTheme('dark')}
              aria-pressed={theme === 'dark'}
            >
              <FaIcon icon={uiIcons.moon} className="ft-theme-toggle__icon" />
              <span>{t('common.dark')}</span>
            </button>
            <button
              type="button"
              className={`ft-theme-toggle__btn${theme === 'light' ? ' ft-theme-toggle__btn--active' : ''}`}
              onClick={() => handleTheme('light')}
              aria-pressed={theme === 'light'}
            >
              <FaIcon icon={uiIcons.sun} className="ft-theme-toggle__icon" />
              <span>{t('common.light')}</span>
            </button>
          </div>
        </div>

        <div className="ft-settings__group">
          <p className="ft-settings__label">{t('common.palette')}</p>
          <div className="ft-palette-grid">
            {palettes.map((p) => {
              const colors = theme === 'dark' ? p.swatchDark : p.swatch
              const active = palette === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`ft-palette-card${active ? ' ft-palette-card--active' : ''}`}
                  onClick={() => handlePalette(p.id)}
                  aria-pressed={active}
                >
                  <span
                    className="ft-palette-card__preview"
                    style={{
                      background: `linear-gradient(135deg, ${colors[0]} 0%, ${colors[1]} 100%)`,
                    }}
                    aria-hidden="true"
                  />
                  <span className="ft-palette-card__meta">
                    <span className="ft-palette-card__name">{t(`palettes.${p.id}`)}</span>
                    {active && (
                      <FaIcon icon={uiIcons.check} className="ft-palette-card__check" />
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {undo && (
          <div className="ft-settings__undo" role="status">
            <span>{undo.label}</span>
            <button type="button" className="ft-btn ft-btn--secondary ft-settings__undo-btn" onClick={handleUndo}>
              {t('common.undo')}
            </button>
          </div>
        )}

        <div className="ft-settings__group">
          <p className="ft-settings__label">{t('common.weightUnit')}</p>
          <div className="ft-settings__options ft-settings__options--lg">
            <Chip
              active={settings.weightUnit === 'kg'}
              onClick={() => updateSettings({ weightUnit: 'kg' })}
            >
              kg
            </Chip>
            <Chip
              active={settings.weightUnit === 'lb'}
              onClick={() => updateSettings({ weightUnit: 'lb' })}
            >
              lb
            </Chip>
          </div>
        </div>

        <div className="ft-settings__group">
          <p className="ft-settings__label">{t('common.defaultRest')}</p>
          <p className="ft-settings__hint">{t('settings.defaultRestHint')}</p>
          <div className="ft-settings__options ft-settings__options--wrap">
            {REST_OPTIONS.map((s) => (
              <Chip
                key={s}
                active={settings.defaultRestSeconds === s}
                onClick={() => updateSettings({ defaultRestSeconds: s })}
              >
                {s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}
              </Chip>
            ))}
          </div>
          <div className="ft-settings__toggles">
            <button
              type="button"
              className={`ft-settings__toggle${settings.restByRpe !== false ? ' ft-settings__toggle--on' : ''}`}
              onClick={() => updateSettings({ restByRpe: settings.restByRpe === false })}
              aria-pressed={settings.restByRpe !== false}
            >
              <FaIcon icon={uiIcons.rpe} className="ft-settings__toggle-icon" />
              <span>{t('settings.restByRpe')}</span>
            </button>
          </div>
        </div>

        <div className="ft-settings__group">
          <p className="ft-settings__label">{t('dashLayout.title')}</p>
          <p className="ft-settings__hint">{t('dashLayout.hint')}</p>
          <div className="ft-settings__layouts" role="radiogroup" aria-label={t('dashLayout.title')}>
            {DASHBOARD_LAYOUTS.map((id) => {
              const on = dashboardLayoutOf(settings) === id
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`ft-settings__layout${on ? ' ft-settings__layout--on' : ''}`}
                  onClick={() => updateSettings({ dashboardLayout: id })}
                >
                  <LayoutGlyph id={id} />
                  <span className="ft-settings__layout-name">{t(`dashLayout.${id}`)}</span>
                  <span className="ft-settings__layout-desc">{t(`dashLayout.${id}Desc`)}</span>
                </button>
              )
            })}
          </div>
          <p className="ft-settings__label ft-settings__label--sub">{t('dashLayout.goal')}</p>
          <div className="ft-settings__options ft-settings__options--wrap">
            {WEEKLY_GOALS.map((n) => (
              <Chip key={n} active={weeklyGoalOf(settings) === n} onClick={() => updateSettings({ weeklyGoal: n })}>
                {n}
              </Chip>
            ))}
          </div>
        </div>

        <div className="ft-settings__group">
          <p className="ft-settings__label">{t('liveLayout.title')}</p>
          <p className="ft-settings__hint">{t('liveLayout.hint')}</p>
          <div className="ft-settings__layouts" role="radiogroup" aria-label={t('liveLayout.title')}>
            {LIVE_LAYOUTS.map((id) => {
              // A layout that no longer exists (the old Coach view) reads as Classic.
              const current = LIVE_LAYOUTS.includes(settings.liveLayout) ? settings.liveLayout : 'classic'
              const on = current === id
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`ft-settings__layout${on ? ' ft-settings__layout--on' : ''}`}
                  onClick={() => updateSettings({ liveLayout: id })}
                >
                  <LayoutGlyph id={id} />
                  <span className="ft-settings__layout-name">{t(`liveLayout.${id}`)}</span>
                  <span className="ft-settings__layout-desc">{t(`liveLayout.${id}Desc`)}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="ft-settings__group">
          <p className="ft-settings__label">{t('settings.timerAlerts')}</p>
          <p className="ft-settings__hint">{t('settings.timerAlertsHint')}</p>
          <div className="ft-settings__toggles">
            <button
              type="button"
              className={`ft-settings__toggle${settings.timerSound !== false ? ' ft-settings__toggle--on' : ''}`}
              onClick={() => updateSettings({ timerSound: settings.timerSound === false })}
              aria-pressed={settings.timerSound !== false}
            >
              <FaIcon
                icon={settings.timerSound !== false ? uiIcons.volumeOn : uiIcons.volumeOff}
                className="ft-settings__toggle-icon"
              />
              <span>{t('settings.timerSound')}</span>
            </button>
            <button
              type="button"
              className={`ft-settings__toggle${settings.timerVibrate !== false ? ' ft-settings__toggle--on' : ''}`}
              onClick={() => updateSettings({ timerVibrate: settings.timerVibrate === false })}
              aria-pressed={settings.timerVibrate !== false}
            >
              <FaIcon icon={uiIcons.timer} className="ft-settings__toggle-icon" />
              <span>{t('settings.timerVibrate')}</span>
            </button>
          </div>
        </div>

        <div className="ft-settings__group">
          <p className="ft-settings__label">{t('data.title')}</p>
          <div className="ft-btn-row">
            <button type="button" className="ft-btn ft-btn--secondary" onClick={handleExport}>
              {t('data.export')}
            </button>
            <button type="button" className="ft-btn ft-btn--secondary" onClick={handleImportClick}>
              {t('data.import')}
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={handleImportFile}
          />
          {dataMsg && <p className="ft-settings__hint">{dataMsg}</p>}
        </div>
      </div>
    </BottomSheet>
  )
}

export function SettingsButton({ onClick }) {
  const { t } = useLocale()
  return (
    <button type="button" className="ft-icon-btn" onClick={onClick} aria-label={t('common.settings')}>
      <FaIcon icon={uiIcons.settings} className="ft-icon-btn__icon" />
    </button>
  )
}

export function useSettingsSheet() {
  const [open, setOpen] = useState(false)
  return {
    settingsOpen: open,
    openSettings: () => setOpen(true),
    closeSettings: () => setOpen(false),
  }
}
