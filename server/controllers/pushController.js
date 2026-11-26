import { createRequire } from "module";
import { PushModel } from "../models/pushModel.js";

const require = createRequire(import.meta.url);
const webpush = require("web-push");

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY?.trim();
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY?.trim();
const VAPID_SUBJECT = (process.env.VAPID_SUBJECT || "mailto:hydrotrack@example.com").trim();

export let isWebPushConfigured = Boolean(
  VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY
);

if (isWebPushConfigured) {
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  } catch (err) {
    console.error("Failed to initialize VAPID details:", err.message);
    isWebPushConfigured = false;
  }
}

function toMinutes(timeStr) {
  const [h, m] = String(timeStr || "07:00").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function getLocalTimeInfo(timezoneOffsetMinutes) {
  // timezone_offset from browser getTimezoneOffset() (e.g. -420 for UTC+7)
  const utcMs = Date.now();
  const localMs = utcMs - (Number(timezoneOffsetMinutes) || -420) * 60 * 1000;
  const localDate = new Date(localMs);
  const year = localDate.getUTCFullYear();
  const month = localDate.getUTCMonth() + 1;
  const day = localDate.getUTCDate();
  const hours = localDate.getUTCHours();
  const minutes = localDate.getUTCMinutes();
  return {
    dateKey: `${year}-${month}-${day}`,
    minutesOfDay: hours * 60 + minutes,
    hhmm: `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`,
  };
}

function findMatchingSlot(sub) {
  const wakeMin = toMinutes(sub.wake_time);
  const sleepMin = toMinutes(sub.sleep_time);
  const step = Math.max(30, Number(sub.interval_minutes) || 90);
  const endMin = sleepMin > wakeMin ? sleepMin : wakeMin + 14 * 60;
  const { dateKey, minutesOfDay } = getLocalTimeInfo(sub.timezone_offset);

  const slotMinutes = new Set();
  for (let t = wakeMin; t <= endMin; t += step) {
    slotMinutes.add(t % (24 * 60));
  }
  if (Array.isArray(sub.custom_times)) {
    sub.custom_times.forEach((timeStr) => {
      if (typeof timeStr === "string" && timeStr.includes(":")) {
        slotMinutes.add(toMinutes(timeStr) % (24 * 60));
      }
    });
  }

  for (const t of slotMinutes) {
    // Match within a 5-minute window after scheduled slot so cron intervals don't miss it
    if (minutesOfDay >= t && minutesOfDay < t + 5) {
      const h = Math.floor(t / 60) % 24;
      const m = t % 60;
      const slotHHMM = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      return {
        slotKey: `${dateKey}-${slotHHMM}`,
        slotHHMM,
      };
    }
  }
  return null;
}

async function dispatchPush(sub, payload) {
  const pushConfig = {
    endpoint: sub.endpoint,
    keys: {
      p256dh: sub.p256dh,
      auth: sub.auth,
    },
  };

  try {
    await webpush.sendNotification(pushConfig, JSON.stringify(payload));
    return { ok: true };
  } catch (err) {
    if (err.statusCode === 404 || err.statusCode === 410) {
      await PushModel.deleteByEndpoint(sub.endpoint);
    }
    return { ok: false, error: err.message };
  }
}

export async function runScheduledPushCheck() {
  if (!isWebPushConfigured) return { checked: 0, sent: 0 };

  const subs = await PushModel.getAllEnabled();
  let sent = 0;

  for (const sub of subs) {
    const match = findMatchingSlot(sub);
    if (!match || sub.last_sent_slot === match.slotKey) continue;

    const result = await dispatchPush(sub, {
      title: `Waktunya Minum (${match.slotHHMM} WIB) - HydroTrack`,
      body: "Yuk minum segelas air sekarang agar target hidrasi harianmu tetap terjaga.",
      url: "/",
    });

    if (result.ok) {
      await PushModel.markSlotSent(sub.id, match.slotKey);
      sent += 1;
    }
  }

  return { checked: subs.length, sent };
}

export const PushController = {
  getPublicKey(req, res) {
    if (!isWebPushConfigured) {
      return res.status(503).json({
        success: false,
        message: "VAPID keys belum dikonfigurasi di server.",
      });
    }
    res.json({ success: true, publicKey: VAPID_PUBLIC_KEY });
  },

  async subscribe(req, res) {
    try {
      const {
        user_identifier,
        subscription,
        wake_time,
        sleep_time,
        interval_minutes,
        custom_times = [],
        timezone_offset,
        enabled = true,
      } = req.body;

      if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
        return res.status(400).json({
          success: false,
          message: "Data push subscription tidak valid.",
        });
      }

      const saved = await PushModel.upsertSubscription({
        user_identifier: user_identifier || "anon",
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        wake_time,
        sleep_time,
        interval_minutes,
        custom_times,
        timezone_offset,
        enabled,
      });

      res.status(201).json({ success: true, data: saved });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },

  async unsubscribe(req, res) {
    try {
      const { endpoint } = req.body;
      if (endpoint) {
        await PushModel.disableByEndpoint(endpoint);
      }
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },

  async sendTest(req, res) {
    try {
      if (!isWebPushConfigured) {
        return res.status(503).json({
          success: false,
          message: "VAPID keys belum dikonfigurasi.",
        });
      }

      const { user_identifier, endpoint } = req.body;
      const subs = user_identifier
        ? await PushModel.getByUser(user_identifier)
        : [];

      const targets = endpoint
        ? subs.filter((s) => s.endpoint === endpoint)
        : subs;

      if (targets.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Perangkat belum terdaftar untuk Web Push.",
        });
      }

      let sent = 0;
      for (const sub of targets) {
        const result = await dispatchPush(sub, {
          title: "Tes Web Push HydroTrack",
          body: "Notifikasi ini dikirim dari server dan tetap masuk meski web ditutup.",
          url: "/",
        });
        if (result.ok) sent += 1;
      }

      res.json({ success: true, sent });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },

  async runCron(req, res) {
    try {
      const summary = await runScheduledPushCheck();
      res.json({ success: true, ...summary });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },
};
