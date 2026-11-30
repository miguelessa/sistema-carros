export function installIdleSession({ userId, onWarning, onExpire, onActivity = () => {}, simulateWarning = false, windowTarget = window, documentTarget = document, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
  const timeoutMs = 5 * 60 * 1000
  const warningMs = 60 * 1000
  const key = `frota:last-activity:${userId}`
  let lastActivity = now(), timer, expired = false
  try {
    const saved = Number(windowTarget.localStorage.getItem(key))
    if (saved > 0 && saved <= lastActivity) lastActivity = saved
    else windowTarget.localStorage.setItem(key, String(lastActivity))
  } catch {}
  if (simulateWarning) {
                                                                            
    lastActivity = now() - (timeoutMs - warningMs)
    try { windowTarget.localStorage.setItem(key, String(lastActivity)) } catch {}
  }

  function check() {
    clearTimer(timer)
    if (expired) return
    const remaining = timeoutMs - (now() - lastActivity)
    if (remaining <= 0) {
      expired = true
      onWarning(null)
      onExpire()
      return
    }
    const warning = remaining <= warningMs
    onWarning(warning ? true : null)
    timer = setTimer(check, warning ? remaining : remaining - warningMs)
  }
  function activity(event) {
    if (!event?.isTrusted || expired) return
                                                                
    if (now() - lastActivity >= timeoutMs - warningMs) { check(); return }
    if (now() - lastActivity < 1000) return
    lastActivity = now()
    onActivity(false)
    try { windowTarget.localStorage.setItem(key, String(lastActivity)) } catch {}
    check()
  }
  function continueSession(event) {
    if (!event?.isTrusted || expired) return
    if (now() - lastActivity >= timeoutMs) { check(); return }
    lastActivity = now()
    onActivity(true)
    try { windowTarget.localStorage.setItem(key, String(lastActivity)) } catch {}
    check()
  }
  function sync(event) {
    if (expired || event.key !== key || !event.newValue) return
    const value = Number(event.newValue)
    if (Number.isFinite(value) && value > lastActivity && value <= now()) {
      lastActivity = value
      check()
    }
  }
  const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'input']
  events.forEach(name => windowTarget.addEventListener(name, activity, { passive: true }))
  windowTarget.addEventListener('storage', sync)
  windowTarget.addEventListener('focus', check)
  documentTarget.addEventListener('visibilitychange', check)
  check()
  return {
    activity,
    continueSession,
    cleanup() {
      expired = true
      clearTimer(timer)
      events.forEach(name => windowTarget.removeEventListener(name, activity))
      windowTarget.removeEventListener('storage', sync)
      windowTarget.removeEventListener('focus', check)
      documentTarget.removeEventListener('visibilitychange', check)
    },
  }
}
