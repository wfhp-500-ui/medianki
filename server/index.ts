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

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

(async () => {
  await setupAuth(app);
  registerAuthRoutes(app);
  registerRoutes(app);

  if (isProd) {
    const distPath = path.join(__dirname, "../dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const PORT = isProd ? (process.env.PORT ? parseInt(process.env.PORT) : 5000) : 3001;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MediAnki server running on port ${PORT}`);
  });
})();
