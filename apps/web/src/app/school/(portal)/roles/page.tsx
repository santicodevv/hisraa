import { SchoolRouteBoundary } from "@/features/school/components/school-route-boundary";
import { SchoolRolesPage } from "@/features/school/server/roles-page";

export default function Page() {
  return (
    <SchoolRouteBoundary>
      <SchoolRolesPage />
    </SchoolRouteBoundary>
  );
}
