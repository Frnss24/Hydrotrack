import { pool } from "../config/db.js";

export const PushModel = {
  async upsertSubscription(data) {
    const {
      user_identifier,
      endpoint,
      p256dh,
      auth,
      wake_time = "07:00",
      sleep_time = "22:00",
      interval_minutes = 90,
      custom_times = [],
      timezone_offset = -420,
      enabled = true,
    } = data;

    const { rows } = await pool.query(
      `INSERT INTO push_subscriptions (
        user_identifier, endpoint, p256dh, auth,
        wake_time, sleep_time, interval_minutes, custom_times, timezone_offset, enabled, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, now())
      ON CONFLICT (endpoint) DO UPDATE SET
        user_identifier = EXCLUDED.user_identifier,
        p256dh = EXCLUDED.p256dh,
        auth = EXCLUDED.auth,
        wake_time = EXCLUDED.wake_time,
        sleep_time = EXCLUDED.sleep_time,
        interval_minutes = EXCLUDED.interval_minutes,
        custom_times = EXCLUDED.custom_times,
        timezone_offset = EXCLUDED.timezone_offset,
        enabled = EXCLUDED.enabled,
        updated_at = now()
      RETURNING *`,
      [
        user_identifier,
        endpoint,
        p256dh,
        auth,
        wake_time,
        sleep_time,
        interval_minutes,
        JSON.stringify(Array.isArray(custom_times) ? custom_times : []),
        timezone_offset,
        enabled,
      ]
    );
    return rows[0];
  },

  async disableByEndpoint(endpoint) {
    await pool.query(
      "UPDATE push_subscriptions SET enabled = false, updated_at = now() WHERE endpoint = $1",
      [endpoint]
    );
  },

  async deleteByEndpoint(endpoint) {
    await pool.query("DELETE FROM push_subscriptions WHERE endpoint = $1", [
      endpoint,
    ]);
  },

  async getByUser(userIdentifier) {
    const { rows } = await pool.query(
      "SELECT * FROM push_subscriptions WHERE user_identifier = $1 AND enabled = true",
      [userIdentifier]
    );
    return rows;
  },

  async getAllEnabled() {
    const { rows } = await pool.query(
      "SELECT * FROM push_subscriptions WHERE enabled = true"
    );
    return rows;
  },

  async markSlotSent(id, slotKey) {
    await pool.query(
      "UPDATE push_subscriptions SET last_sent_slot = $1, updated_at = now() WHERE id = $2",
      [slotKey, id]
    );
  },
};
