import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { serverApiFetch } from "@/lib/api/server-api";
import {
  WORKING_YEAR_COOKIE,
  resolveWorkingYear,
  type SchoolYearOptionsDto,
  type WorkingYear,
} from "../schemas/working-year";
import { getSchoolContext } from "./school-context";

/** Año de trabajo de la solicitud: la cookie del usuario validada contra los años reales del colegio. */
export const getWorkingYear = cache(async (): Promise<WorkingYear> => {
  const { session, contextResult } = await getSchoolContext();
  if (!session || !contextResult?.ok) return resolveWorkingYear(null);
  const [store, options] = await Promise.all([
    cookies(),
    serverApiFetch<SchoolYearOptionsDto>("/api/tenant/academic/years/options"),
  ]);
  return resolveWorkingYear(
    options.ok ? options.data : null,
    store.get(WORKING_YEAR_COOKIE)?.value ?? null,
  );
});
