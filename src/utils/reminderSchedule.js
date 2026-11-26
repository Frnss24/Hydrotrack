export const REMINDER_STORAGE_KEY = 'hydrotrack_reminder_settings'
export const REMINDER_LAST_NOTIFIED_KEY = 'hydrotrack_last_notified_slot'
export const REMINDER_EVENT = 'hydrotrack:reminder-changed'
export const INTERVAL_OPTIONS = [45, 60, 90, 120]

export const DEFAULT_REMINDER_SETTINGS = {
  enabled: false,
  wakeTime: '07:00',
  sleepTime: '22:00',
  intervalMinutes: 90,
  customTimes: [],
}

export function loadReminderSettings() {
  try {
    const raw = localStorage.getItem(REMINDER_STORAGE_KEY)
    return raw
      ? {
          ...DEFAULT_REMINDER_SETTINGS,
          ...JSON.parse(raw),
          customTimes: Array.isArray(JSON.parse(raw)?.customTimes)
            ? JSON.parse(raw).customTimes
            : [],
        }
      : DEFAULT_REMINDER_SETTINGS
  } catch {
    return DEFAULT_REMINDER_SETTINGS
  }
}

export function saveReminderSettings(nextSettings) {
  try {
    localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(nextSettings))
    window.dispatchEvent(new Event(REMINDER_EVENT))
  } catch {
    /* ignore */
  }
}

export function toMinutes(timeStr) {
  const [h, m] = String(timeStr || '07:00').split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export function formatMinutes(totalMin) {
  const h = Math.floor(totalMin / 60) % 24
  const m = totalMin % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function buildReminderSchedule(settings, targetMl = 2100) {
  const wakeMin = toMinutes(settings.wakeTime)
  const sleepMin = toMinutes(settings.sleepTime)
  const step = Math.max(30, Number(settings.intervalMinutes) || 90)
  const endMin = sleepMin > wakeMin ? sleepMin : wakeMin + 14 * 60

  const slotMap = new Map()
  for (let t = wakeMin; t <= endMin; t += step) {
    slotMap.set(t, { min: t, isCustom: false })
  }

  if (Array.isArray(settings.customTimes)) {
    settings.customTimes.forEach((timeStr) => {
      if (typeof timeStr === 'string' && timeStr.includes(':')) {
        const min = toMinutes(timeStr)
        slotMap.set(min, { min, isCustom: true })
      }
    })
  }

  if (slotMap.size === 0) {
    slotMap.set(wakeMin, { min: wakeMin, isCustom: false })
  }

  const sortedSlots = Array.from(slotMap.values()).sort((a, b) => a.min - b.min)
  const perSessionMl = Math.round(targetMl / sortedSlots.length)
  const now = new Date()
  const nowMin = now.getHours() * 60 + now.getMinutes()

  return sortedSlots.map((slot, idx) => ({
    id: `${slot.min}-${slot.isCustom ? 'custom' : 'auto'}`,
    time: formatMinutes(slot.min),
    minutes: slot.min,
    amountMl: perSessionMl,
    isCustom: slot.isCustom,
    label: slot.isCustom
      ? 'Pengingat Custom'
      : idx === 0
        ? 'Minum Setelah Bangun'
        : idx === sortedSlots.length - 1
          ? 'Sesi Sebelum Tidur'
          : 'Sesi Hidrasi Berkala',
    isPast: slot.min < nowMin,
    isNext:
      slot.min >= nowMin && (idx === 0 || sortedSlots[idx - 1].min < nowMin),
  }))
}

export async function showHydroNotification(title, body) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return false
  }

  const options = {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: 'hydrotrack-hydration-reminder',
    renotify: true,
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration()
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options)
        return true
      }
    }
  } catch {
    /* fallback to window Notification */
  }

  try {
    new Notification(title, options)
    return true
  } catch {
    return false
  }
}
