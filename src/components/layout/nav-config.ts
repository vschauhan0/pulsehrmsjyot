import type { Role } from "@prisma/client";

export type NavIcon =
  | "dashboard" | "attendance" | "employees" | "departments" | "regularization"
  | "reports" | "payroll" | "audit" | "settings";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
}

/** Sidebar items per role. Pages also enforce roles on the server; this only controls visibility. */
export const NAV: Record<Role, NavItem[]> = {
  EMPLOYEE: [
    { href: "/employee", label: "Dashboard", icon: "dashboard" },
    { href: "/employee/attendance", label: "Attendance", icon: "attendance" },
    { href: "/employee/reports", label: "Monthly Reports", icon: "reports" },
    { href: "/settings", label: "Settings", icon: "settings" },
  ],
  MANAGER: [
    { href: "/manager", label: "Dashboard", icon: "dashboard" },
    { href: "/manager/attendance", label: "Attendance", icon: "attendance" },
    { href: "/manager/employees", label: "Employees", icon: "employees" },
    { href: "/manager/regularizations", label: "Regularization", icon: "regularization" },
    { href: "/manager/reports", label: "Monthly Reports", icon: "reports" },
    { href: "/settings", label: "Settings", icon: "settings" },
  ],
  HR_ADMIN: [
    { href: "/hr", label: "Dashboard", icon: "dashboard" },
    { href: "/hr/attendance", label: "Attendance", icon: "attendance" },
    { href: "/hr/employees", label: "Employees", icon: "employees" },
    { href: "/hr/departments", label: "Departments", icon: "departments" },
    { href: "/hr/reports", label: "Monthly Reports", icon: "reports" },
    { href: "/hr/payroll", label: "Payroll Lock", icon: "payroll" },
    { href: "/hr/audit-logs", label: "Audit Logs", icon: "audit" },
    { href: "/settings", label: "Settings", icon: "settings" },
  ],
};

export const ROLE_LABEL: Record<Role, string> = {
  EMPLOYEE: "Employee",
  MANAGER: "Manager",
  HR_ADMIN: "HR Admin",
};

/** Human titles for path segments, used by the breadcrumb. */
export const SEGMENT_TITLES: Record<string, string> = {
  employee: "Employee",
  manager: "Manager",
  hr: "HR Admin",
  attendance: "Attendance",
  reports: "Monthly Reports",
  employees: "Employees",
  departments: "Departments",
  regularizations: "Regularization",
  payroll: "Payroll Lock",
  "audit-logs": "Audit Logs",
  settings: "Settings",
};
