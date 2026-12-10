import { Suspense, type ReactNode } from "react";
import { SchoolHomeLoading } from "./home/school-home-loading";
export function SchoolRouteBoundary({ children }: { children: ReactNode }) {
  return <Suspense fallback={<SchoolHomeLoading />}>{children}</Suspense>;
}
