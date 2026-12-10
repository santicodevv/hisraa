import { SchoolHomeContent } from "@/features/school/server/home-page";
import { SchoolRouteBoundary } from "@/features/school/components/school-route-boundary";
export default function Page() {
  return (
    <SchoolRouteBoundary>
      <SchoolHomeContent />
    </SchoolRouteBoundary>
  );
}
