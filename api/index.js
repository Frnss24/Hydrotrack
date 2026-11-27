import app from "../server/index.js";

// Entry point Serverless Function Vercel: meneruskan semua request /api ke Express app
export default function handler(req, res) {
  return app(req, res);
}
