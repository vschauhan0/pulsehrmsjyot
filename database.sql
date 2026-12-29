-- PulseHR – complete PostgreSQL schema (concatenation of prisma/migrations in order).
-- Generated for reference; the canonical way to create the schema is: npx prisma migrate deploy

-- ===== 20261229120926_init =====
-- CreateEnum
CREATE TYPE "Role" AS ENUM ('EMPLOYEE', 'MANAGER', 'HR_ADMIN');

-- CreateEnum
CREATE TYPE "RecordStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('OPEN', 'COMPLETED', 'INCOMPLETE', 'REGULARIZED');

-- CreateEnum
CREATE TYPE "PayrollStatus" AS ENUM ('OPEN', 'LOCKED');

-- CreateEnum
CREATE TYPE "RegularizationStatus" AS ENUM ('APPLIED');

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500),
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "manager_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "employee_code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(100) NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'EMPLOYEE',
    "department_id" UUID,
    "designation" VARCHAR(120),
    "manager_id" UUID,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_sessions" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "attendance_date" DATE NOT NULL,
    "punch_in" TIMESTAMPTZ(3) NOT NULL,
    "punch_out" TIMESTAMPTZ(3),
    "status" "SessionStatus" NOT NULL DEFAULT 'OPEN',
    "review_flag" VARCHAR(40),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_regularizations" (
    "id" UUID NOT NULL,
    "attendance_session_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "manager_id" UUID NOT NULL,
    "attendance_date" DATE NOT NULL,
    "original_punch_in" TIMESTAMPTZ(3) NOT NULL,
    "original_punch_out" TIMESTAMPTZ(3),
    "original_status" "SessionStatus" NOT NULL,
    "corrected_punch_in" TIMESTAMPTZ(3) NOT NULL,
    "corrected_punch_out" TIMESTAMPTZ(3) NOT NULL,
    "reason" VARCHAR(200) NOT NULL,
    "remark" VARCHAR(1000) NOT NULL,
    "status" "RegularizationStatus" NOT NULL DEFAULT 'APPLIED',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_regularizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_periods" (
    "id" UUID NOT NULL,
    "month" SMALLINT NOT NULL,
    "year" SMALLINT NOT NULL,
    "status" "PayrollStatus" NOT NULL DEFAULT 'OPEN',
    "locked_by" UUID,
    "locked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payroll_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_attendance_snapshots" (
    "id" UUID NOT NULL,
    "payroll_period_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "employee_code_snapshot" VARCHAR(20) NOT NULL,
    "employee_name_snapshot" VARCHAR(120) NOT NULL,
    "department_name_snapshot" VARCHAR(120),
    "days_present" INTEGER NOT NULL,
    "total_worked_minutes" INTEGER NOT NULL,
    "incomplete_days" INTEGER NOT NULL,
    "regularized_days" INTEGER NOT NULL,
    "attendance_status" VARCHAR(30) NOT NULL,
    "generated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payroll_attendance_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "action" VARCHAR(60) NOT NULL,
    "entity_type" VARCHAR(60) NOT NULL,
    "entity_id" VARCHAR(64),
    "old_value" JSONB,
    "new_value" JSONB,
    "ip_address" VARCHAR(64),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_sessions" (
    "id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "departments_code_key" ON "departments"("code");

-- CreateIndex
CREATE UNIQUE INDEX "departments_name_key" ON "departments"("name");

-- CreateIndex
CREATE UNIQUE INDEX "departments_manager_id_key" ON "departments"("manager_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_employee_code_key" ON "users"("employee_code");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_department_id_idx" ON "users"("department_id");

-- CreateIndex
CREATE INDEX "users_role_status_idx" ON "users"("role", "status");

-- CreateIndex
CREATE INDEX "attendance_sessions_employee_id_attendance_date_idx" ON "attendance_sessions"("employee_id", "attendance_date");

-- CreateIndex
CREATE INDEX "attendance_sessions_attendance_date_idx" ON "attendance_sessions"("attendance_date");

-- CreateIndex
CREATE INDEX "attendance_sessions_status_idx" ON "attendance_sessions"("status");

-- CreateIndex
CREATE INDEX "attendance_regularizations_employee_id_attendance_date_idx" ON "attendance_regularizations"("employee_id", "attendance_date");

-- CreateIndex
CREATE INDEX "attendance_regularizations_manager_id_idx" ON "attendance_regularizations"("manager_id");

-- CreateIndex
CREATE INDEX "attendance_regularizations_attendance_session_id_idx" ON "attendance_regularizations"("attendance_session_id");

-- CreateIndex
CREATE INDEX "payroll_periods_status_idx" ON "payroll_periods"("status");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_periods_year_month_key" ON "payroll_periods"("year", "month");

-- CreateIndex
CREATE INDEX "payroll_attendance_snapshots_employee_id_idx" ON "payroll_attendance_snapshots"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_attendance_snapshots_payroll_period_id_employee_id_key" ON "payroll_attendance_snapshots"("payroll_period_id", "employee_id");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_idx" ON "audit_logs"("actor_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");

-- CreateIndex
CREATE UNIQUE INDEX "auth_sessions_token_hash_key" ON "auth_sessions"("token_hash");

-- CreateIndex
CREATE INDEX "auth_sessions_user_id_idx" ON "auth_sessions"("user_id");

-- CreateIndex
CREATE INDEX "auth_sessions_expires_at_idx" ON "auth_sessions"("expires_at");

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_regularizations" ADD CONSTRAINT "attendance_regularizations_attendance_session_id_fkey" FOREIGN KEY ("attendance_session_id") REFERENCES "attendance_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_regularizations" ADD CONSTRAINT "attendance_regularizations_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_regularizations" ADD CONSTRAINT "attendance_regularizations_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_locked_by_fkey" FOREIGN KEY ("locked_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_attendance_snapshots" ADD CONSTRAINT "payroll_attendance_snapshots_payroll_period_id_fkey" FOREIGN KEY ("payroll_period_id") REFERENCES "payroll_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_attendance_snapshots" ADD CONSTRAINT "payroll_attendance_snapshots_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ===== 20261229121000_integrity_constraints =====
-- PulseHR integrity constraints that Prisma's schema language cannot express.

-- 1. A session can never end before (or at) the moment it started.
ALTER TABLE "attendance_sessions"
  ADD CONSTRAINT "attendance_sessions_out_after_in"
  CHECK ("punch_out" IS NULL OR "punch_out" > "punch_in");

-- 2. Status must agree with the presence of a punch-out.
ALTER TABLE "attendance_sessions"
  ADD CONSTRAINT "attendance_sessions_status_consistency"
  CHECK (
    ("status" IN ('OPEN', 'INCOMPLETE') AND "punch_out" IS NULL)
    OR ("status" IN ('COMPLETED', 'REGULARIZED') AND "punch_out" IS NOT NULL)
  );

-- 3. At most one OPEN (currently punched-in) session per employee.
--    This is the database backstop against duplicate / concurrent Punch IN requests.
CREATE UNIQUE INDEX "attendance_sessions_one_open_per_employee"
  ON "attendance_sessions" ("employee_id")
  WHERE "status" = 'OPEN';

-- 4. Regularized times must be ordered too.
ALTER TABLE "attendance_regularizations"
  ADD CONSTRAINT "attendance_regularizations_out_after_in"
  CHECK ("corrected_punch_out" > "corrected_punch_in");

-- 5. Valid payroll month / year, and lock metadata consistent with status.
ALTER TABLE "payroll_periods"
  ADD CONSTRAINT "payroll_periods_month_range" CHECK ("month" BETWEEN 1 AND 12),
  ADD CONSTRAINT "payroll_periods_year_range" CHECK ("year" BETWEEN 2000 AND 2100),
  ADD CONSTRAINT "payroll_periods_lock_consistency" CHECK (
    ("status" = 'OPEN' AND "locked_at" IS NULL AND "locked_by" IS NULL)
    OR ("status" = 'LOCKED' AND "locked_at" IS NOT NULL AND "locked_by" IS NOT NULL)
  );

-- 6. Snapshot counters are non-negative.
ALTER TABLE "payroll_attendance_snapshots"
  ADD CONSTRAINT "payroll_snapshots_non_negative" CHECK (
    "days_present" >= 0 AND "total_worked_minutes" >= 0
    AND "incomplete_days" >= 0 AND "regularized_days" >= 0
  );

-- 7. Payroll lock enforcement at the database layer (defence in depth).
--    Any INSERT / UPDATE / DELETE of attendance data whose attendance_date falls in a
--    LOCKED payroll month is rejected, regardless of which code path issued it.
--    The only bypass is the audited administrative recovery procedure, which sets
--    the transaction-local flag  SET LOCAL pulsehr.recovery_mode = 'on'
--    (see docs / scripts/admin-recovery.ts).
CREATE OR REPLACE FUNCTION pulsehr_assert_period_open() RETURNS trigger AS $$
DECLARE
  d date;
  locked boolean;
BEGIN
  IF current_setting('pulsehr.recovery_mode', true) = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' THEN
    d := OLD.attendance_date;
  ELSE
    d := NEW.attendance_date;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM payroll_periods
    WHERE year = EXTRACT(YEAR FROM d)::int
      AND month = EXTRACT(MONTH FROM d)::int
      AND status = 'LOCKED'
  ) INTO locked;

  -- An UPDATE that moves a row out of a locked month is also forbidden.
  IF NOT locked AND TG_OP = 'UPDATE' AND OLD.attendance_date IS DISTINCT FROM NEW.attendance_date THEN
    SELECT EXISTS (
      SELECT 1 FROM payroll_periods
      WHERE year = EXTRACT(YEAR FROM OLD.attendance_date)::int
        AND month = EXTRACT(MONTH FROM OLD.attendance_date)::int
        AND status = 'LOCKED'
    ) INTO locked;
  END IF;

  IF locked THEN
    RAISE EXCEPTION 'PAYROLL_PERIOD_LOCKED: attendance for % belongs to a locked payroll period', d
      USING ERRCODE = 'P0001';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER attendance_sessions_payroll_lock
  BEFORE INSERT OR UPDATE OR DELETE ON "attendance_sessions"
  FOR EACH ROW EXECUTE FUNCTION pulsehr_assert_period_open();

CREATE TRIGGER attendance_regularizations_payroll_lock
  BEFORE INSERT OR UPDATE OR DELETE ON "attendance_regularizations"
  FOR EACH ROW EXECUTE FUNCTION pulsehr_assert_period_open();

-- 8. Locked periods and their snapshots are immutable.
CREATE OR REPLACE FUNCTION pulsehr_protect_locked_period() RETURNS trigger AS $$
BEGIN
  IF current_setting('pulsehr.recovery_mode', true) = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF TG_OP = 'DELETE' AND OLD.status = 'LOCKED' THEN
    RAISE EXCEPTION 'PAYROLL_PERIOD_LOCKED: a locked payroll period cannot be deleted' USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'LOCKED' THEN
    RAISE EXCEPTION 'PAYROLL_PERIOD_LOCKED: a locked payroll period cannot be modified or reopened' USING ERRCODE = 'P0001';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER payroll_periods_immutable_when_locked
  BEFORE UPDATE OR DELETE ON "payroll_periods"
  FOR EACH ROW EXECUTE FUNCTION pulsehr_protect_locked_period();

CREATE OR REPLACE FUNCTION pulsehr_protect_snapshots() RETURNS trigger AS $$
BEGIN
  IF current_setting('pulsehr.recovery_mode', true) = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  RAISE EXCEPTION 'PAYROLL_SNAPSHOT_IMMUTABLE: payroll snapshots cannot be modified or deleted' USING ERRCODE = 'P0001';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER payroll_snapshots_immutable
  BEFORE UPDATE OR DELETE ON "payroll_attendance_snapshots"
  FOR EACH ROW EXECUTE FUNCTION pulsehr_protect_snapshots();

-- 9. Audit log is append-only.
CREATE OR REPLACE FUNCTION pulsehr_audit_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AUDIT_LOG_APPEND_ONLY: audit log entries cannot be modified or deleted' USING ERRCODE = 'P0001';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_append_only
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION pulsehr_audit_append_only();

-- ===== 20261229121544_snapshot_pending_review =====
-- AlterTable
ALTER TABLE "payroll_attendance_snapshots" ADD COLUMN     "pending_review_days" INTEGER NOT NULL DEFAULT 0;
