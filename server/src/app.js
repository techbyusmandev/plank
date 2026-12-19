import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { config } from "./config.js";
import { notFound, errorHandler } from "./middleware/errors.js";
import health from "./routes/health.js";
import auth from "./routes/auth.js";
import boards from "./routes/boards.js";
import lists from "./routes/lists.js";
import cards from "./routes/cards.js";

const app = express();

app.set("trust proxy", 1); // real client IPs behind the Next.js proxy / a load balancer
app.use(helmet());
app.use(cors({ origin: config.clientOrigin, credentials: true }));
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
if (process.env.NODE_ENV !== "test")
  app.use(morgan(config.isProd ? "combined" : "dev"));
app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: process.env.NODE_ENV === "test" ? 10000 : 600,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);

app.use("/api/health", health);
app.use("/api/auth", auth);
app.use("/api/boards", boards);
app.use("/api/lists", lists);
app.use("/api/cards", cards);

app.use(notFound);
app.use(errorHandler);

export default app;
