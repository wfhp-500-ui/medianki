import express from "express";
import cors from "cors";
import { setupAuth, registerAuthRoutes } from "./replit_integrations/auth";
import { registerRoutes } from "./routes";

const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

(async () => {
  await setupAuth(app);
  registerAuthRoutes(app);
  registerRoutes(app);

  const PORT = 3001;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MediAnki API server running on port ${PORT}`);
  });
})();
