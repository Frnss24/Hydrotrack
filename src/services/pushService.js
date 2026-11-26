import { apiClient } from '../config/api'
import { getUserIdentifier } from './userService'

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

async function getReadyRegistration() {
  if (!('serviceWorker' in navigator)) return null
  return navigator.serviceWorker.ready
}

export async function subscribeToWebPush(settings) {
  const reg = await getReadyRegistration()
  if (!reg || !('pushManager' in reg)) {
    throw new Error('Browser tidak mendukung Web Push.')
  }

  const keyRes = await apiClient.get('/api/push/vapid-public-key')
  const publicKey = keyRes?.publicKey
  if (!publicKey) {
    throw new Error('VAPID public key belum tersedia di server.')
  }

  let subscription = await reg.pushManager.getSubscription()
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    })
  }

  await apiClient.post('/api/push/subscribe', {
    user_identifier: getUserIdentifier(),
    subscription: subscription.toJSON(),
    wake_time: settings.wakeTime,
    sleep_time: settings.sleepTime,
    interval_minutes: settings.intervalMinutes,
    custom_times: settings.customTimes || [],
    timezone_offset: new Date().getTimezoneOffset(),
    enabled: true,
  })

  return subscription
}

export async function syncPushSchedule(settings) {
  const reg = await getReadyRegistration()
  if (!reg || !('pushManager' in reg)) return
  const subscription = await reg.pushManager.getSubscription()
  if (!subscription) return

  await apiClient.post('/api/push/subscribe', {
    user_identifier: getUserIdentifier(),
    subscription: subscription.toJSON(),
    wake_time: settings.wakeTime,
    sleep_time: settings.sleepTime,
    interval_minutes: settings.intervalMinutes,
    custom_times: settings.customTimes || [],
    timezone_offset: new Date().getTimezoneOffset(),
    enabled: settings.enabled,
  })
}

export async function unsubscribeFromWebPush() {
  const reg = await getReadyRegistration()
  if (!reg || !('pushManager' in reg)) return
  const subscription = await reg.pushManager.getSubscription()
  if (subscription) {
    await apiClient.post('/api/push/unsubscribe', {
      endpoint: subscription.endpoint,
    })
  }
}

export async function sendTestWebPush() {
  const reg = await getReadyRegistration()
  const subscription = reg ? await reg.pushManager.getSubscription() : null
  const res = await apiClient.post('/api/push/test', {
    user_identifier: getUserIdentifier(),
    endpoint: subscription?.endpoint,
  })
  return res
}
