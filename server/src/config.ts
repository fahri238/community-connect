import dotenv from "dotenv";
dotenv.config();

const env = {
  PORT: parseInt(process.env.PORT ?? "3001", 10),
  NODE_ENV: process.env.NODE_ENV ?? "development",
  DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/hubchat",
  JWT_SECRET: process.env.JWT_SECRET ?? "dev-secret-change-me",
  JWT_ACCESS_EXPIRES: process.env.JWT_ACCESS_EXPIRES ?? "15m",
  JWT_REFRESH_EXPIRES: process.env.JWT_REFRESH_EXPIRES ?? "7d",
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? "http://localhost:8080",
} as const;

export default env;
