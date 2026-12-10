"use client";
import { useState } from "react";
import type { ReportCardSnapshotDto } from "@/lib/api/types";
import { matchesGradingQuery } from "../../grading/schemas/grading-view";
import { paginateRecords } from "../../students/schemas/student-directory";
import { parsePublishedFinal } from "../schemas/published-final-view";

export function usePublishedFinalHistory(snapshots: readonly ReportCardSnapshotDto[]) {
  const [query, updateQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const filtered = [...snapshots]
    .filter((snapshot) =>
      matchesGradingQuery(`${snapshot.studentFullName} ${snapshot.studentCode}`, query),
    )
    .sort(
      (a, b) =>
        b.publishedAtUtc.localeCompare(a.publishedAtUtc) || b.versionNumber - a.versionNumber,
    );
  const list = paginateRecords(filtered, page);
  const selected = snapshots.find((snapshot) => snapshot.id === selectedId) ?? null;
  const payload = selected ? parsePublishedFinal(selected.immutablePayloadJson) : null;
  return {
    query,
    setQuery: (value: string) => {
      updateQuery(value);
      setPage(1);
    },
    list,
    setPage,
    selected,
    payload,
    open: setSelectedId,
    close: () => setSelectedId(null),
  };
}
