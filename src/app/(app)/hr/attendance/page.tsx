import { requirePageUser } from "@/lib/auth/session";
import { readParams, type SearchParams } from "@/lib/search-params";
import { PageHeader } from "@/components/shared/page-header";
import { AttendanceBrowser } from "@/components/attendance/attendance-browser";

export const metadata = { title: "Attendance Monitoring" };

export default async function HrAttendancePage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser(["HR_ADMIN"]);
  return (
    <>
      <PageHeader title="Attendance monitoring" description="Attendance across all departments. HR can regularize any open-period record; locked periods are read-only." />
      <AttendanceBrowser actor={user} params={await readParams(searchParams)} basePath="/hr/attendance" />
    </>
  );
}
