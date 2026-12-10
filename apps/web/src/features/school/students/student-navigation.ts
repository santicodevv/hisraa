export function studentProfileHref(id: string, query: string, status: string, page: number) {
  const returnTo = "/students?" + new URLSearchParams({ q: query, status, page: String(page) });
  return "/students/" + id + "?" + new URLSearchParams({ returnTo });
}

export type StudentProfileTab = "summary" | "guardians" | "enrollments" | "documents";

export function isStudentProfileTab(value: string | null): value is StudentProfileTab {
  return (
    value === "summary" || value === "guardians" || value === "enrollments" || value === "documents"
  );
}

export function resolveStudentProfileTab(value: string | null): StudentProfileTab {
  return isStudentProfileTab(value) ? value : "summary";
}

export function studentProfileTabHref(
  pathname: string,
  search: string,
  tab: StudentProfileTab,
  hash = "",
) {
  const params = new URLSearchParams(search);
  params.set("tab", tab);
  return `${pathname}?${params.toString()}${hash}`;
}
