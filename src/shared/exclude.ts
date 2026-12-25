export const DEFAULT_EXCLUDED = [
  '1password', 'bitwarden', 'keepass', 'lastpass', 'dashlane',
  'bank', 'banking', 'paypal', 'venmo',
  'whatsapp', 'discord', 'telegram', 'signal', 'messenger',
  'incognito', 'inprivate', 'private browsing'
]

/** Whole-word, case-insensitive match against the app name and window title. */
export function isExcluded(list: string[], app: string, title: string): boolean {
  const hay = `${app}\n${title}`
  return list.some((x) => {
    const w = x.trim()
    return w !== '' && new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(hay)
  })
}
