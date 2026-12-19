import "dotenv/config";

const isProd = process.env.NODE_ENV === "production";
if (isProd && !process.env.JWT_SECRET)
  throw new Error("JWT_SECRET must be set in production");

export const config = {
  isProd,
  port: Number(process.env.PORT || 4000),
  databaseUrl:
    process.env.DATABASE_URL ||
    "postgresql://postgres:admin@localhost:5432/plank",
  jwtSecret: process.env.JWT_SECRET || "dev-only-secret",
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:3000",
};
