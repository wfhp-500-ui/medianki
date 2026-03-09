import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { setupAuth, registerAuthRoutes } from "./replit_integrations/auth";
import { registerRoutes } from "./routes";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const isProd = process.env.NODE_ENV === "production";
const PORT = process.env.PORT ? parseInt(process.env.PORT) : (isProd ? 5000 : 3001);

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/health", (_req, res) => res.json({ status: "ok", port: PORT, env: process.env.NODE_ENV }));

app.listen(PORT, "0.0.0.0", async () => {
  console.log(`MediAnki server listening on port ${PORT}`);
  console.log(`NODE_ENV=${process.env.NODE_ENV}, REPL_ID=${process.env.REPL_ID ? "set" : "MISSING"}, SESSION_SECRET=${process.env.SESSION_SECRET ? "set" : "MISSING"}, DATABASE_URL=${process.env.DATABASE_URL ? "set" : "MISSING"}`);

  try {
    await setupAuth(app);
    console.log("Auth setup complete");
  } catch (err) {
    console.error("setupAuth FAILED:", err);
  }

  try {
    registerAuthRoutes(app);
    registerRoutes(app);
    console.log("Routes registered");
  } catch (err) {
    console.error("Route registration FAILED:", err);
  }

  if (isProd) {
    const distPath = path.join(__dirname, "../dist");
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    console.log(`Serving static files from ${distPath}`);
  }
});
