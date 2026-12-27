"use client";
import { useMemo, useState } from "react";
import { paginateRoster } from "../../courses/schemas/course-schemas";
import {
  filterReportCardSections,
  type ReportCardSectionDto,
} from "../schemas/report-card-schemas";

const PAGE_SIZE = 12;

export function useReportCardList(sections: readonly ReportCardSectionDto[]) {
  const [query, updateQuery] = useState("");
  const [page, setPage] = useState(1);
  const filtered = useMemo(() => filterReportCardSections(sections, query), [sections, query]);
  return {
    query,
    setQuery: (value: string) => {
      updateQuery(value);
      setPage(1);
    },
    list: paginateRoster(filtered, page, PAGE_SIZE),
    setPage,
  };
}
