import { execSync } from "node:child_process";

/** Apply migrations to the test database before integration tests run. */
export default function setup() {
  if (!process.env.DATABASE_URL?.includes("test")) {
    throw new Error("Refusing to run tests: DATABASE_URL must point to a test database (name containing 'test'). Create .env.test from .env.test.example.");
  }
  execSync("npx prisma migrate deploy", { stdio: "pipe", env: process.env });
}
