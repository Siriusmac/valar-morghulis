const key = 'skey:appearance'

export function restoreAppearance() {
  try {
    const theme = localStorage.getItem(key)
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme
  } catch {
    // When storage is blocked, CSS follows the device setting.
  }
}

export function toggleAppearance() {
  const root = document.documentElement
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches
  root.dataset.theme = dark ? 'light' : 'dark'
  try {
    localStorage.setItem(key, root.dataset.theme)
  } catch {
    // The selected appearance remains active for this session.
  }
}
