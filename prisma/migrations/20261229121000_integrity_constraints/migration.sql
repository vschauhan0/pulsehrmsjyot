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
