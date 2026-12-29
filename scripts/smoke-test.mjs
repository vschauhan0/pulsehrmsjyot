#!/usr/bin/env node
/**
 * End-to-end smoke test against a running PulseHR deployment (local or Vercel).
 *   BASE_URL=https://your-app.vercel.app node scripts/smoke-test.mjs
 * Uses the seeded demo accounts. It punches the demo employee IN and OUT once.
 */
const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const PASSWORD = process.env.DEMO_PASSWORD || "PulseHR@123";
let failures = 0;

function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}

async function call(path, { method = "GET", body, cookie } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, setCookie: res.headers.get("set-cookie") };
}

async function login(identifier) {
  const r = await call("/api/auth/login", { method: "POST", body: { identifier, password: PASSWORD } });
  const cookie = r.setCookie?.split(";")[0];
  check(`login ${identifier}`, r.status === 200 && !!cookie, `-> ${r.json?.data?.redirectTo ?? r.status}`);
  return cookie;
}

const health = await call("/api/health");
check("health endpoint", health.status === 200 && health.json?.database === "ok");
check("unauthenticated API is rejected", (await call("/api/attendance/today")).status === 401);
check("invalid login is rejected", (await call("/api/auth/login", { method: "POST", body: { identifier: "employee@pulsehr.demo", password: "nope" } })).status === 401);

const emp = await login("employee@pulsehr.demo");
const mgr = await login("manager@pulsehr.demo");
const hr = await login("hr@pulsehr.demo");

const today = await call("/api/attendance/today", { cookie: emp });
check("employee can read today", today.status === 200);
if (today.json?.data?.openSession) await call("/api/attendance/punch-out", { method: "POST", cookie: emp });
const pin = await call("/api/attendance/punch-in", { method: "POST", cookie: emp });
check("punch IN", pin.status === 201, pin.json?.data?.message ?? pin.json?.error?.message);
check("duplicate punch IN rejected", (await call("/api/attendance/punch-in", { method: "POST", cookie: emp })).status === 409);
const pout = await call("/api/attendance/punch-out", { method: "POST", cookie: emp });
check("punch OUT", pout.status === 200, pout.json?.data?.message ?? pout.json?.error?.message);
check("punch OUT without IN rejected", (await call("/api/attendance/punch-out", { method: "POST", cookie: emp })).status === 409);

check("employee blocked from HR API", (await call("/api/hr/payroll", { cookie: emp })).status === 403);
check("manager blocked from HR API", (await call("/api/hr/payroll", { cookie: mgr })).status === 403);
const mEmps = await call("/api/employees", { cookie: mgr });
const depts = new Set((mEmps.json?.data ?? []).map((e) => e.department?.name));
check("manager sees only own department", mEmps.status === 200 && depts.size === 1, [...depts].join(","));

const missing = await call("/api/manager/missing-punches", { cookie: mgr });
check("manager missing-punch detection", missing.status === 200, `${missing.json?.data?.length ?? 0} item(s)`);

const periods = await call("/api/hr/payroll", { cookie: hr });
check("HR lists payroll periods", periods.status === 200);
const lockedP = (periods.json?.data ?? []).find((p) => p.status === "LOCKED");
check("a locked period exists (seed)", !!lockedP, lockedP?.label ?? "");
if (lockedP) {
  const rows = await call(`/api/hr/attendance?month=${lockedP.month}&year=${lockedP.year}&pageSize=1`, { cookie: hr });
  const row = rows.json?.data?.[0];
  if (row) {
    const day = await call(`/api/attendance/day?employeeId=${row.employee.id}&date=${row.date}`, { cookie: hr });
    const s = day.json?.data?.sessions?.[0];
    check("locked day reported as locked", day.json?.data?.periodLocked === true);
    const reg = await call("/api/manager/regularizations", {
      method: "POST", cookie: hr,
      body: { sessionId: s.id, correctedPunchIn: `${row.date}T09:00`, correctedPunchOut: `${row.date}T18:00`, reason: "Smoke test", remark: "Smoke test - must be rejected" },
    });
    check("modification of locked attendance rejected", reg.status === 423 || reg.status === 422, `${reg.status} ${reg.json?.error?.message ?? ""}`);
  }
  const relock = await call(`/api/hr/payroll/${lockedP.id}/lock`, { method: "POST", cookie: hr, body: { confirm: true } });
  check("re-locking a locked period rejected", relock.status === 409);
}
const gen = await call("/api/hr/payroll/generate", { method: "POST", cookie: hr, body: { month: new Date().getMonth() + 1, year: new Date().getFullYear() } });
check("HR generates monthly summary", gen.status === 200, `${gen.json?.data?.rows?.length ?? 0} employees`);
const csv = await fetch(`${BASE}/api/reports/export?type=monthly&month=${new Date().getMonth() + 1}&year=${new Date().getFullYear()}`, { headers: { Cookie: hr } });
check("CSV export", csv.status === 200 && (csv.headers.get("content-type") ?? "").includes("text/csv"));

for (const c of [emp, mgr, hr]) await call("/api/auth/logout", { method: "POST", cookie: c });
console.log(failures ? `\n${failures} check(s) failed` : "\nAll smoke checks passed");
process.exit(failures ? 1 : 0);
