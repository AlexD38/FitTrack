const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

/**
 * Split "102,5" into characters keyed by their place around the decimal separator
 * (units, tens… then tenths…), so a column keeps its identity when the number grows
 * or gains a decimal, and only the digits that change roll.
 */
function placedChars(text) {
  const sepIndex = text.search(/[.,]/)
  const intEnd = sepIndex >= 0 ? sepIndex : text.length
  return text.split('').map((ch, i) => {
    let key
    if (i < intEnd) key = `i${intEnd - 1 - i}`
    else if (i === sepIndex) key = 'sep'
    else key = `f${i - sepIndex}`
    return { ch, key, digit: /\d/.test(ch) }
  })
}

/**
 * Odometer-style number: each digit is a 0–9 strip that slides to its value, so changing
 * the number rolls its digits like a counter. Non-digits (separator, "PDC") stay put.
 */
export function RollingNumber({ value, className = '' }) {
  const text = String(value ?? '')
  const hasDigit = /\d/.test(text)
  return (
    <span className={`ft-odo${className ? ` ${className}` : ''}`}>
      <span className="ft-sr-only">{text}</span>
      <span className="ft-odo__chars" aria-hidden="true">
        {hasDigit
          ? placedChars(text).map(({ ch, key, digit }) =>
              digit ? (
                <span key={key} className="ft-odo__digit">
                  <span className="ft-odo__strip" style={{ transform: `translateY(${-Number(ch) * 10}%)` }}>
                    {DIGITS.map((d) => (
                      <span key={d} className="ft-odo__cell">
                        {d}
                      </span>
                    ))}
                  </span>
                </span>
              ) : (
                <span key={key} className="ft-odo__static">
                  {ch}
                </span>
              ),
            )
          : text}
      </span>
    </span>
  )
}
