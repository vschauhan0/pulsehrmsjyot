import { requirePageUser } from "@/lib/auth/session";
import { readParams, type SearchParams } from "@/lib/search-params";
import { PageHeader } from "@/components/shared/page-header";
import { AttendanceBrowser } from "@/components/attendance/attendance-browser";

export const metadata = { title: "Department Attendance" };

export default async function ManagerAttendancePage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser(["MANAGER"]);
  return (
    <>
      <PageHeader title="Department attendance" description={`Daily attendance logs for ${user.departmentName ?? "your department"}. Regularize incomplete or flagged days from the Action column.`} />
      <AttendanceBrowser actor={user} params={await readParams(searchParams)} basePath="/manager/attendance" />
    </>
  );
}
