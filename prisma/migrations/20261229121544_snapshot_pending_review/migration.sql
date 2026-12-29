-- AlterTable
ALTER TABLE "payroll_attendance_snapshots" ADD COLUMN     "pending_review_days" INTEGER NOT NULL DEFAULT 0;
