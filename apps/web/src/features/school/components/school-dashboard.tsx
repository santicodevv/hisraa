"use client";

import type { ReactNode } from "react";
import type { AppSidebarProps } from "@/components/shell/sidebar-types";
import { Button } from "@/components/ui/button";
import { ProblemAlert } from "@/components/api/problem-alert";
import { useSchoolDashboard, type SchoolDashboardData } from "../hooks/use-school-dashboard";
import { SchoolHomeHeader, SchoolHomeIntro } from "./home/school-home-header";
import { SchoolHomeActions } from "./home/school-home-actions";
import { SchoolHomeMetrics } from "./home/school-home-metrics";
import { SchoolHomeChart } from "./home/school-home-chart";
import { SchoolHomeSections } from "./home/school-home-sections";
import { SchoolQuickSearchDialog } from "../search/components/school-quick-search-dialog";
import { useSchoolQuickSearch } from "../search/hooks/use-school-quick-search";
import styles from "./home/school-home.module.css";
import { canReadModule, type SchoolModuleCode } from "../modules/module-access";

export function SchoolDashboard({
  data,
  user,
  commercialStatus,
}: {
  data: SchoolDashboardData;
  user: AppSidebarProps["user"];
  commercialStatus?: ReactNode;
}) {
  const state = useSchoolDashboard(data);
  const canReadEnrollments =
    state.hasPermission("institution.enrollments.read") && state.canRead("enrollments");
  const canReadStudents =
    state.hasPermission("institution.students.read") && state.canRead("students");
  const canReadCourses =
    state.hasPermission("institution.academic.courses.read") && state.canRead("academic");
  const canReadGrades =
    state.hasPermission("institution.academic.grades.read") && state.canRead("academic");
  const readableModules =
    data.capabilities?.modules
      .filter((item) => canReadModule(data.capabilities?.modules, item.code as SchoolModuleCode))
      .map((item) => item.code) ?? [];
  const {
    listboxId,
    dialogRef,
    inputRef,
    query,
    students,
    shortcuts,
    entries,
    loading,
    problem,
    activeIndex,
    setActiveIndex,
    openSearch,
    closeSearch,
    navigateTo,
    handleQueryChange,
    handleInputKeyDown,
  } = useSchoolQuickSearch({
    enabled: canReadStudents,
    permissions: data.permissions,
    readableModules,
  });
  const context = {
    status: data.institutionStatus,
    years: data.academic?.academicYears ?? [],
    year: state.year,
    onYearChange: state.setYear,
    canReadStudents,
    onOpenSearch: openSearch,
  };

  return (
    <div className={styles.dashboard} data-school-dashboard="" aria-busy={state.refreshing}>
      <SchoolHomeHeader
        {...context}
        user={user}
        brandName={data.tenantName ?? "Hisraa"}
        brandLogoUrl={data.brandLogoUrl ?? "/api/bff/tenant/settings/logo"}
      />
      <div className={styles.content}>
        <SchoolHomeIntro {...context} name={data.name} />
        {commercialStatus}
        {data.problems.length > 0 && (
          <div className="space-y-3">
            {data.problems.map(({ source, problem }) => (
              <ProblemAlert key={source} problem={problem} />
            ))}
            <Button variant="outline" onClick={state.refresh} disabled={state.refreshing}>
              {state.refreshing ? "Actualizando…" : "Reintentar"}
            </Button>
          </div>
        )}
        {data.capabilities && (
          <>
            <SchoolHomeMetrics
              students={canReadStudents ? state.activeStudentsCount : null}
              activeStudentsTrend={canReadStudents ? state.activeStudentsTrend : []}
              enrollments={state.activeEnrollmentsCount}
              sections={state.enabledSectionsCount}
              seats={state.availableSeatsCount}
              capacity={state.sections.reduce((total, section) => total + section.capacity, 0)}
              yearCode={state.yearData?.code}
              activeEnrollmentChart={canReadEnrollments ? state.activeEnrollmentChart : []}
              canReadStudents={canReadStudents}
              canReadCourses={canReadCourses}
              canReadGrades={canReadGrades}
            />
            <div className={styles.lower}>
              <SchoolHomeChart
                chart={state.chart}
                available={state.enrollmentSummaryAvailable}
                noYear={data.academic !== null && data.academic.academicYears.length === 0}
                allowed={canReadEnrollments}
                canOrganize={
                  state.canOrganize && state.hasPermission("institution.academic.years.read")
                }
              />
              <div className={styles.right}>
                <SchoolHomeSections
                  key={state.year}
                  sections={state.sections}
                  available={state.enrollmentSummaryAvailable}
                  allowed={canReadEnrollments}
                  canReadCourses={canReadCourses}
                />
                <SchoolHomeActions
                  permissions={data.permissions}
                  readableModules={readableModules}
                />
              </div>
            </div>
          </>
        )}
      </div>
      {canReadStudents && (
        <SchoolQuickSearchDialog
          listboxId={listboxId}
          contextLabel="Inicio"
          dialogRef={dialogRef}
          inputRef={inputRef}
          query={query}
          students={students}
          shortcuts={shortcuts}
          entries={entries}
          loading={loading}
          problem={problem}
          activeIndex={activeIndex}
          onActiveIndexChange={setActiveIndex}
          onQueryChange={handleQueryChange}
          onInputKeyDown={handleInputKeyDown}
          onClose={closeSearch}
          onSelect={navigateTo}
        />
      )}
    </div>
  );
}
