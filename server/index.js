import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { isDatabaseConfigured } from "./config/db.js";
import categoryRoutes from "./routes/categoryRoutes.js";
import beverageRoutes from "./routes/beverageRoutes.js";
import logRoutes from "./routes/logRoutes.js";
import pushRoutes from "./routes/pushRoutes.js";
import { runScheduledPushCheck } from "./controllers/pushController.js";

dotenv.config();

const app = express();
// Mengaktifkan CORS agar frontend PWA bisa mengakses API dan parsing body JSON
app.use(cors());
app.use(express.json());

// Endpoint utama untuk mengecek status API dan koneksi database Neon
app.get("/api", (req, res) => {
  res.json({
    success: true,
    name: "HydroTrack API – Daily Hydration Tracker",
    version: "1.0.0",
    database: "Neon PostgreSQL",
    databaseConfigured: isDatabaseConfigured,
    endpoints: ["/api/categories", "/api/beverages", "/api/logs", "/api/push"],
  });
});

// Guard: mengembalikan 503 jika DATABASE_URL belum dikonfigurasi
app.use("/api", (req, res, next) => {
  if (!isDatabaseConfigured) {
    return res.status(503).json({
      success: false,
      message:
        "Database Neon belum dikonfigurasi. Isi DATABASE_URL di file .env.",
    });
  }
  next();
});

// Mendaftarkan seluruh route RESTful API (Kategori, Minuman, Catatan Air, dan Web Push)
app.use("/api/categories", categoryRoutes);
app.use("/api/beverages", beverageRoutes);
app.use("/api/logs", logRoutes);
app.use("/api/push", pushRoutes);

// Menjalankan server lokal (di Vercel serverless tidak menjalankan app.listen)
const port = process.env.PORT || 3000;
if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
  app.listen(port, () => {
    console.log(`HydroTrack API running on http://localhost:${port}`);
    setInterval(() => {
      runScheduledPushCheck().catch(() => {});
    }, 60 * 1000);
  });
}

export default app;
