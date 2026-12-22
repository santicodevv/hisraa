"use client";
import { useEffect, useState } from "react";
import { usePagedQuery } from "../../academic/hooks/use-paged-query";
import { fetchTechnicalTracks } from "../api/technical-tracks-api";
import {
  TECHNICAL_TRACK_PAGE_SIZE,
  type TechnicalTrackDto,
} from "../schemas/technical-track-schemas";

/** Lista paginada de técnicas con búsqueda diferida (0% JSX). */
export function useTechnicalTrackList(enabled: boolean, academicYearId: string | null = null) {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const query = usePagedQuery<TechnicalTrackDto>({
    enabled,
    pageSize: TECHNICAL_TRACK_PAGE_SIZE,
    filter: academicYearId ?? undefined,
    search,
    refreshKey: null,
    load: async (page, signal) => {
      const result = await fetchTechnicalTracks(
        { search, page, pageSize: TECHNICAL_TRACK_PAGE_SIZE, academicYearId },
        signal,
      );
      return result.ok
        ? { ...result, data: { items: result.data.items, total: result.data.totalCount } }
        : result;
    },
  });

  return {
    ...query,
    searchInput,
    search,
    setSearchInput: (value: string) => {
      setSearchInput(value);
      query.setPage(1);
    },
  };
}
export type TechnicalTrackListState = ReturnType<typeof useTechnicalTrackList>;
