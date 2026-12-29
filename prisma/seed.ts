/**
 * PulseHR demo seed.
 *
 *   npm run db:seed              – seeds an empty database (skips if users already exist)
 *   SEED_RESET=true npm run db:seed – wipes ALL data first (TRUNCATE) and reseeds
 *
 * Generates attendance relative to the day the seed runs:
 *   - month M-2: complete history, then LOCKED through the real payroll lock service
 *   - month M-1 and the current month: OPEN, with incomplete / flagged / regularized days
 *   - today: some employees are currently punched in (the demo employee is not, so the
 *     Punch IN flow can be demonstrated immediately)
 */
import { PrismaClient, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { addDays, currentBusinessMonth, dateToDb, monthBounds, todayStr, zonedInputToUtc } from "../src/lib/time";

const prisma = new PrismaClient();
const PASSWORD = "PulseHR@123";

// Deterministic pseudo-random generator so every seed produces the same pattern.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261229);
const between = (min: number, max: number) => Math.floor(min + rand() * (max - min + 1));
const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const at = (date: string, minutes: number) => zonedInputToUtc(`${date}T${hhmm(minutes)}`);

const DEPARTMENTS = [
  { code: "ENG", name: "Engineering", description: "Product engineering, QA and DevOps." },
  { code: "SAL", name: "Sales & Marketing", description: "Business development, marketing and customer success." },
  { code: "OPS", name: "Operations", description: "Finance operations, administration and facilities." },
];

type SeedUser = { code: string; name: string; email: string; role: Role; dept?: string; designation: string; status?: "ACTIVE" | "INACTIVE" };

const USERS: SeedUser[] = [
  { code: "HR001", name: "Kavya Nair", email: "hr@pulsehr.demo", role: "HR_ADMIN", designation: "HR Administrator" },
  { code: "MGR001", name: "Arjun Mehta", email: "manager@pulsehr.demo", role: "MANAGER", dept: "ENG", designation: "Engineering Manager" },
  { code: "MGR002", name: "Neha Kapoor", email: "neha.kapoor@pulsehr.demo", role: "MANAGER", dept: "SAL", designation: "Sales Manager" },
  { code: "MGR003", name: "Rahul Verma", email: "rahul.verma@pulsehr.demo", role: "MANAGER", dept: "OPS", designation: "Operations Manager" },
  { code: "EMP001", name: "Ananya Iyer", email: "employee@pulsehr.demo", role: "EMPLOYEE", dept: "ENG", designation: "Software Engineer" },
  { code: "EMP002", name: "Vikram Singh", email: "vikram.singh@pulsehr.demo", role: "EMPLOYEE", dept: "ENG", designation: "Senior Software Engineer" },
  { code: "EMP003", name: "Meera Joshi", email: "meera.joshi@pulsehr.demo", role: "EMPLOYEE", dept: "ENG", designation: "QA Engineer" },
  { code: "EMP004", name: "Rohan Das", email: "rohan.das@pulsehr.demo", role: "EMPLOYEE", dept: "ENG", designation: "DevOps Engineer" },
  { code: "EMP005", name: "Sneha Reddy", email: "sneha.reddy@pulsehr.demo", role: "EMPLOYEE", dept: "SAL", designation: "Account Executive" },
  { code: "EMP006", name: "Karan Malhotra", email: "karan.malhotra@pulsehr.demo", role: "EMPLOYEE", dept: "SAL", designation: "Marketing Specialist" },
  { code: "EMP007", name: "Pooja Bansal", email: "pooja.bansal@pulsehr.demo", role: "EMPLOYEE", dept: "SAL", designation: "Customer Success Associate" },
  { code: "EMP008", name: "Aditya Rao", email: "aditya.rao@pulsehr.demo", role: "EMPLOYEE", dept: "SAL", designation: "Sales Associate" },
  { code: "EMP009", name: "Ishita Gupta", email: "ishita.gupta@pulsehr.demo", role: "EMPLOYEE", dept: "OPS", designation: "Finance Associate" },
  { code: "EMP010", name: "Siddharth Kulkarni", email: "siddharth.kulkarni@pulsehr.demo", role: "EMPLOYEE", dept: "OPS", designation: "Operations Executive" },
  { code: "EMP011", name: "Divya Menon", email: "divya.menon@pulsehr.demo", role: "EMPLOYEE", dept: "OPS", designation: "Administrative Officer" },
  { code: "EMP012", name: "Manish Tiwari", email: "manish.tiwari@pulsehr.demo", role: "EMPLOYEE", dept: "OPS", designation: "Facilities Coordinator", status: "INACTIVE" },
];

async function reset() {
  // TRUNCATE bypasses row-level triggers, so it can clear locked periods and the append-only audit log.
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE
    audit_logs, payroll_attendance_snapshots, payroll_periods, attendance_regularizations,
    attendance_sessions, auth_sessions, users, departments RESTART IDENTITY CASCADE`);
}

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.SEED_ALLOW_PRODUCTION !== "true") {
    throw new Error("Refusing to seed with NODE_ENV=production. Set SEED_ALLOW_PRODUCTION=true to seed a demo deployment.");
  }
  const existing = await prisma.user.count();
  if (existing > 0) {
    if (process.env.SEED_RESET !== "true") {
      console.log(`Database already contains ${existing} users – skipping seed. Run with SEED_RESET=true to wipe and reseed.`);
      return;
    }
    console.log("SEED_RESET=true – wiping existing data…");
    await reset();
  }

  const now = new Date();
  const passwordHash = await bcrypt.hash(PASSWORD, 12);

  // Departments and users
  const depts: Record<string, string> = {};
  for (const d of DEPARTMENTS) {
    depts[d.code] = (await prisma.department.create({ data: d })).id;
  }
  const users: Record<string, { id: string; role: Role; dept?: string; status: string; name: string; code: string }> = {};
  for (const u of USERS) {
    const created = await prisma.user.create({
      data: {
        employeeCode: u.code, name: u.name, email: u.email, role: u.role, designation: u.designation,
        departmentId: u.dept ? depts[u.dept] : null, status: u.status ?? "ACTIVE", passwordHash,
      },
    });
    users[u.code] = { id: created.id, role: u.role, dept: u.dept, status: created.status, name: u.name, code: u.code };
  }
  const managerOf: Record<string, string> = { ENG: users.MGR001.id, SAL: users.MGR002.id, OPS: users.MGR003.id };
  for (const [code, mgrId] of Object.entries(managerOf)) {
    await prisma.department.update({ where: { id: depts[code] }, data: { managerId: mgrId } });
  }
  for (const u of Object.values(users)) {
    if (u.role === "EMPLOYEE" && u.dept) await prisma.user.update({ where: { id: u.id }, data: { managerId: managerOf[u.dept] } });
  }

  // Attendance
  const cur = currentBusinessMonth(now);
  let y = cur.year, m = cur.month - 2;
  if (m < 1) { m += 12; y--; }
  const lockMonth = { year: y, month: m };
  const startDate = monthBounds(y, m).from;
  const today = todayStr(now);
  const yesterday = addDays(today, -1);
  const curMonthStart = monthBounds(cur.year, cur.month).from;

  const employees = Object.values(users).filter((u) => u.role === "EMPLOYEE");
  const sessions: { employeeId: string; attendanceDate: Date; punchIn: Date; punchOut: Date | null; status: "COMPLETED" | "INCOMPLETE" | "OPEN"; reviewFlag: string | null }[] = [];
  const incompleteCandidates: { code: string; date: string }[] = [];

  for (let d = startDate; d <= yesterday; d = addDays(d, 1)) {
    const dow = new Date(`${d}T12:00:00Z`).getUTCDay();
    if (dow === 0 || dow === 6) continue; // weekends off
    for (const e of employees) {
      // The deactivated employee stopped working ~3 weeks before today.
      if (e.status === "INACTIVE" && d > addDays(today, -21)) continue;
      if (rand() < 0.06) continue; // occasional day off (no records — not inferred as absence)
      const date = dateToDb(d);
      const inMin = between(8 * 60 + 45, 9 * 60 + 50);
      const outMin = between(17 * 60 + 30, 19 * 60 + 5);
      const split = rand() < 0.45;
      if (split) {
        const lunchOut = between(12 * 60 + 50, 13 * 60 + 20);
        const lunchIn = lunchOut + between(30, 50);
        sessions.push({ employeeId: e.id, attendanceDate: date, punchIn: at(d, inMin), punchOut: at(d, lunchOut), status: "COMPLETED", reviewFlag: null });
        sessions.push({ employeeId: e.id, attendanceDate: date, punchIn: at(d, lunchIn), punchOut: at(d, outMin), status: "COMPLETED", reviewFlag: null });
      } else {
        sessions.push({ employeeId: e.id, attendanceDate: date, punchIn: at(d, inMin), punchOut: at(d, outMin), status: "COMPLETED", reviewFlag: null });
      }
    }
  }

  // Inject anomalies into the OPEN months (previous + current).
  const prevMonthStart = monthBounds(...((): [number, number] => { let pm = cur.month - 1, py = cur.year; if (pm < 1) { pm = 12; py--; } return [py, pm]; })()).from;
  const anomalies: { code: string; kind: "MISSING_OUT" | "LONG" }[] = [
    { code: "EMP001", kind: "MISSING_OUT" },
    { code: "EMP001", kind: "MISSING_OUT" },
    { code: "EMP002", kind: "LONG" },
    { code: "EMP003", kind: "MISSING_OUT" },
    { code: "EMP005", kind: "MISSING_OUT" },
    { code: "EMP006", kind: "LONG" },
    { code: "EMP007", kind: "MISSING_OUT" },
    { code: "EMP009", kind: "MISSING_OUT" },
    { code: "EMP010", kind: "MISSING_OUT" },
    { code: "EMP004", kind: "MISSING_OUT" },
  ];
  const usedDays = new Set<string>();
  anomalies.forEach((a, i) => {
    const empId = users[a.code].id;
    // Alternate between the previous month and the current month.
    const candidates = sessions
      .map((s, idx) => ({ s, idx, date: s.attendanceDate.toISOString().slice(0, 10) }))
      .filter((x) => x.s.employeeId === empId && x.date >= (i % 2 === 0 ? curMonthStart : prevMonthStart) && (i % 2 === 0 || x.date < curMonthStart) && !usedDays.has(`${a.code}|${x.date}`));
    const pick = candidates.length ? candidates[Math.floor(candidates.length / 2)] : undefined;
    if (!pick) return;
    usedDays.add(`${a.code}|${pick.date}`);
    // Use the last session of that day.
    const sameDay = sessions.filter((s) => s.employeeId === empId && s.attendanceDate.getTime() === pick.s.attendanceDate.getTime());
    const target = sameDay[sameDay.length - 1];
    if (a.kind === "MISSING_OUT") {
      target.punchOut = null;
      target.status = "INCOMPLETE";
      target.reviewFlag = "MISSING_OUT";
      incompleteCandidates.push({ code: a.code, date: pick.date });
    } else {
      target.punchOut = new Date(target.punchIn.getTime() + (12 * 60 + between(20, 90)) * 60_000);
      target.reviewFlag = "LONG_SESSION";
    }
  });

  // Today: some colleagues are already punched in (not the demo employee).
  for (const code of ["EMP002", "EMP003", "EMP005", "EMP006", "EMP009", "EMP010"]) {
    const inAt = at(today, between(8 * 60 + 50, 9 * 60 + 40));
    if (inAt < now) {
      sessions.push({ employeeId: users[code].id, attendanceDate: dateToDb(today), punchIn: inAt, punchOut: null, status: "OPEN", reviewFlag: null });
    }
  }

  await prisma.attendanceSession.createMany({ data: sessions });
  console.log(`Created ${sessions.length} attendance sessions from ${startDate} to ${today}.`);

  // Regularize a few incomplete days through the real service (creates regularization + audit records).
  const { regularizeSession } = await import("../src/services/regularization.service");
  const { lockPeriod, generateSummary } = await import("../src/services/payroll.service");
  const actorFor = (code: string) => {
    const u = users[code];
    return { id: u.id, role: u.role, departmentId: u.dept ? depts[u.dept] : null, name: u.name, employeeCode: u.code };
  };
  const toRegularize = incompleteCandidates.filter((c) => ["EMP001", "EMP005", "EMP009"].includes(c.code));
  const regularizedDone = new Set<string>();
  for (const c of toRegularize) {
    if (regularizedDone.has(c.code)) continue; // leave the other incomplete day of EMP001 for the demo
    const s = await prisma.attendanceSession.findFirst({ where: { employeeId: users[c.code].id, attendanceDate: dateToDb(c.date), status: "INCOMPLETE" } });
    if (!s) continue;
    const mgr = c.code === "EMP001" ? "MGR001" : c.code === "EMP005" ? "MGR002" : "MGR003";
    const inLocal = new Date(s.punchIn.getTime());
    const inStr = (await import("../src/lib/time")).utcToZonedInput(inLocal);
    await regularizeSession(actorFor(mgr), {
      sessionId: s.id,
      correctedPunchIn: inStr,
      correctedPunchOut: `${c.date}T18:00`,
      reason: "Forgot to punch out",
      remark: "Employee confirmed leaving at 6 PM; verified with team lead.",
    }, { ipAddress: "seed" }, now);
    regularizedDone.add(c.code);
  }

  // Lock the oldest month through the real payroll workflow.
  const hr = actorFor("HR001");
  const gen = await generateSummary(hr, lockMonth, { ipAddress: "seed" }, now);
  await lockPeriod(hr, gen.period.id, { ipAddress: "seed" }, now);
  // Make sure the other months have OPEN period rows.
  await generateSummary(hr, { year: cur.month === 1 ? cur.year - 1 : cur.year, month: cur.month === 1 ? 12 : cur.month - 1 }, { ipAddress: "seed" }, now);

  console.log(`Locked payroll period ${lockMonth.year}-${String(lockMonth.month).padStart(2, "0")}.`);
  console.log("\nDemo accounts (password for all: PulseHR@123)");
  console.log("  HR_ADMIN  hr@pulsehr.demo");
  console.log("  MANAGER   manager@pulsehr.demo  (Engineering)");
  console.log("  EMPLOYEE  employee@pulsehr.demo (Engineering)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
