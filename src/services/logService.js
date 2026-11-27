import { apiClient } from '../config/api'
import { getUserIdentifier } from './userService'

export const LOGS_EVENT = 'hydrotrack:logs-changed'

const getCacheKey = () => `hydrotrack_logs_${getUserIdentifier()}`

export const readLocalLogs = () => {
  try {
    localStorage.removeItem('hydrotrack_logs')
    const raw = localStorage.getItem(getCacheKey())
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export const writeLocalLogs = (logs) => {
  try {
    localStorage.setItem(getCacheKey(), JSON.stringify(logs))
    window.dispatchEvent(new Event(LOGS_EVENT))
  } catch {
    /* ignore */
  }
}

const isOffline = () =>
  typeof navigator !== 'undefined' && navigator.onLine === false

const isPendingItem = (item) =>
  Boolean(item?.pendingSync) || String(item?.id || '').startsWith('local-log-')

class LogService {
  constructor() {
    this.syncingPromise = null
  }

  // Mengirim ulang catatan yang tersimpan lokal saat offline ke Neon DB ketika internet kembali
  async syncPendingLogs() {
    if (isOffline()) return 0
    if (this.syncingPromise) return this.syncingPromise

    this.syncingPromise = (async () => {
      const current = readLocalLogs()
      const pending = current.filter(isPendingItem)
      if (pending.length === 0) return 0

      let syncedCount = 0
      let nextLogs = [...current]

      for (const item of pending) {
        try {
          const res = await apiClient.post('/api/logs', {
            user_identifier: item.user_identifier || getUserIdentifier(),
            beverage_name: item.beverage_name,
            category: item.category,
            amount_ml: item.amount_ml,
            consumed_at: item.consumed_at,
            mood: item.mood,
            notes: item.notes,
          })
          const created = res?.data || res
          nextLogs = nextLogs.map((l) =>
            String(l.id) === String(item.id) ? created : l,
          )
          syncedCount += 1
        } catch {
          break // masih belum bisa menjangkau server
        }
      }

      if (syncedCount > 0) {
        writeLocalLogs(nextLogs)
      }
      return syncedCount
    })()

    try {
      return await this.syncingPromise
    } finally {
      this.syncingPromise = null
    }
  }

  // Mengambil catatan milik perangkat ini dari API Neon (fallback ke cache lokal jika offline)
  async getAll() {
    const userId = getUserIdentifier()
    if (isOffline()) {
      return { success: true, data: readLocalLogs(), isLocal: true }
    }

    try {
      await this.syncPendingLogs()
      const res = await apiClient.get('/api/logs', {
        params: { user_identifier: userId },
      })
      const serverList = Array.isArray(res) ? res : res?.data || []
      // Pertahankan item lokal yang belum sempat tersinkron agar tidak hilang
      const stillPending = readLocalLogs().filter(isPendingItem)
      const merged = [...stillPending, ...serverList]
      localStorage.setItem(getCacheKey(), JSON.stringify(merged))
      return { success: true, data: merged, isLocal: false }
    } catch {
      return { success: true, data: readLocalLogs(), isLocal: true }
    }
  }

  // Menyimpan catatan baru ke API Neon; jika offline, langsung antrekan di localStorage dengan pendingSync: true
  async create(payload) {
    const userId = getUserIdentifier()
    const fullPayload = {
      ...payload,
      user_identifier: userId,
      consumed_at: payload.consumed_at || new Date().toISOString(),
    }

    if (!isOffline()) {
      try {
        const res = await apiClient.post('/api/logs', fullPayload)
        const created = res?.data || res
        const current = readLocalLogs()
        writeLocalLogs([created, ...current])
        return { success: true, data: created }
      } catch {
        /* fallback ke antrean lokal di bawah */
      }
    }

    const localItem = {
      ...fullPayload,
      id: `local-log-${Date.now()}`,
      pendingSync: true,
    }
    const current = readLocalLogs()
    writeLocalLogs([localItem, ...current])
    return { success: true, data: localItem, isLocal: true }
  }

  async update(id, payload) {
    if (!isOffline()) {
      try {
        if (!String(id).startsWith('local-')) {
          await apiClient.put(`/api/logs/${id}`, payload)
        }
      } catch {
        /* fallback ke update lokal */
      }
    }
    const current = readLocalLogs()
    const updated = current.map((item) =>
      String(item.id) === String(id) ? { ...item, ...payload } : item,
    )
    writeLocalLogs(updated)
    return {
      success: true,
      data: updated.find((item) => String(item.id) === String(id)),
    }
  }

  async remove(id) {
    if (!isOffline()) {
      try {
        if (!String(id).startsWith('local-')) {
          await apiClient.delete(`/api/logs/${id}`)
        }
      } catch {
        /* fallback ke hapus lokal */
      }
    }
    const current = readLocalLogs().filter(
      (item) => String(item.id) !== String(id),
    )
    writeLocalLogs(current)
    return { success: true }
  }
}

export default new LogService()
