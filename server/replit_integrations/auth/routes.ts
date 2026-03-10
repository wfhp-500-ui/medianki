import type { Express } from "express";
import { registerAuthRoutes as _register } from "./replitAuth";

export function registerAuthRoutes(app: Express): void {
  _register(app);
}
