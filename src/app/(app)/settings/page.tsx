import { requirePageUser } from "@/lib/auth/session";
import { config } from "@/lib/config";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { ChangePasswordForm } from "@/components/shared/change-password-form";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requirePageUser();
  const rows: [string, React.ReactNode][] = [
    ["Name", user.name],
    ["Employee ID", <span key="c" className="font-mono">{user.employeeCode}</span>],
    ["Email", user.email],
    ["Role", <StatusBadge key="r" status={user.role} />],
    ["Department", user.departmentName ?? "—"],
    ["Designation", user.designation ?? "—"],
  ];
  return (
    <>
      <PageHeader title="Settings" description="Your profile and security settings. Profile details are managed by HR." />
      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Profile">
          <dl className="divide-y">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-3 gap-4 px-4 py-3 text-sm">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="col-span-2">{v}</dd>
              </div>
            ))}
          </dl>
        </SectionCard>
        <SectionCard title="Change password" bodyClassName="p-4">
          <ChangePasswordForm />
        </SectionCard>
        <SectionCard title="Attendance policy" className="lg:col-span-2" bodyClassName="p-4 text-sm text-muted-foreground space-y-2">
          <p>Business timezone: <span className="font-medium text-foreground">{config.timezone}</span>. All punches use server time.</p>
          <p>A session belongs to the date of its punch IN (overnight sessions count towards the start date). Only completed sessions count as worked hours.</p>
          <p>A session open for more than {config.maxSessionHours} hours is treated as a missed punch OUT and must be regularized by a manager. Completed sessions longer than {config.longSessionHours} hours are flagged for review.</p>
          <p>A day is <em>present</em> if it has at least one completed session. Days without punches are not marked absent because no working-day/leave calendar is configured.</p>
        </SectionCard>
      </div>
    </>
  );
}
