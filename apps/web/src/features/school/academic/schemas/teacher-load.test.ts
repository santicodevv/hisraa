import { describe, expect, it } from "vitest";
import {
  assignmentClassTitle,
  coverageLabel,
  coveragePercent,
  coverageSentence,
  coverageTone,
  describeBoard,
  describeTechnicalBoard,
  groupSectionsByGrade,
  normalizePlanSearch,
  planSubjectIds,
  removedWithTeacher,
  resolveSelectedSection,
  samePlan,
  shiftLabel,
  teacherCourses,
  teacherLoadQueryString,
  teacherLoadSummary,
  technicalCoverageSentence,
  technicalGroupKey,
  technicalGroupTitle,
  togglePlanSubject,
  type TeacherLoadSectionDto,
  type TeacherLoadSlotDto,
} from "./teacher-load";

function slot(subjectId: string, overrides: Partial<TeacherLoadSlotDto> = {}): TeacherLoadSlotDto {
  return {
    subjectId,
    subjectCode: subjectId.toUpperCase(),
    subjectName: `Materia ${subjectId}`,
    isTechnical: false,
    inPlan: true,
    assignmentId: null,
    teacherMembershipId: null,
    teacherDisplayName: null,
    ...overrides,
  };
}

function section(
  sectionId: string,
  gradeLevelId: string,
  overrides: Partial<TeacherLoadSectionDto> = {},
): TeacherLoadSectionDto {
  return {
    sectionId,
    gradeLevelId,
    gradeLevelName: `Grado ${gradeLevelId}`,
    sectionCode: "A",
    shift: "Morning",
    tutorDisplayName: null,
    studentsCount: 0,
    plannedCount: 0,
    coveredCount: 0,
    slots: [],
    ...overrides,
  };
}

describe("teacher load coverage", () => {
  it("tells apart grades without plan, incomplete and complete courses", () => {
    expect(coverageTone({ plannedCount: 0, coveredCount: 0 })).toBe("none");
    expect(coverageTone({ plannedCount: 9, coveredCount: 6 })).toBe("partial");
    expect(coverageTone({ plannedCount: 9, coveredCount: 9 })).toBe("complete");
    expect(coverageLabel({ plannedCount: 9, coveredCount: 6 })).toBe("6/9");
    expect(coverageLabel({ plannedCount: 0, coveredCount: 0 })).toBe("Sin plan");
    expect(coveragePercent({ plannedCount: 3, coveredCount: 1 })).toBe(33);
    expect(coveragePercent({ plannedCount: 0, coveredCount: 0 })).toBe(0);
    expect(coverageSentence({ plannedCount: 9, coveredCount: 6 })).toBe(
      "6 de 9 materias con docente",
    );
  });

  it("summarizes what is missing in the year", () => {
    expect(
      describeBoard({ sectionsCount: 0, missingAssignments: 0, gradesWithoutPlan: 0 }).tone,
    ).toBe("neutral");
    expect(
      describeBoard({ sectionsCount: 4, missingAssignments: 1, gradesWithoutPlan: 2 }),
    ).toEqual({
      tone: "warning",
      text: "1 materia sin docente · 2 grados sin plan",
    });
    expect(
      describeBoard({ sectionsCount: 4, missingAssignments: 0, gradesWithoutPlan: 0 }).tone,
    ).toBe("success");
  });
});

describe("teacher load board helpers", () => {
  it("builds the query without default values", () => {
    expect(teacherLoadQueryString({ search: "  ", status: "all", page: 2 })).toBe(
      "page=2&pageSize=10",
    );
    expect(
      teacherLoadQueryString({ academicYearId: "y", search: " mate ", status: "incomplete" }),
    ).toBe("academicYearId=y&search=mate&status=incomplete&page=1&pageSize=10");
  });

  it("groups consecutive courses by grade and keeps the selection on the page", () => {
    const items = [section("a", "1"), section("b", "1"), section("c", "2")];
    expect(groupSectionsByGrade(items).map((group) => group.sections.length)).toEqual([2, 1]);
    expect(resolveSelectedSection(items, "c")?.sectionId).toBe("c");
    expect(resolveSelectedSection(items, "gone")?.sectionId).toBe("a");
    expect(resolveSelectedSection([], "a")).toBeNull();
  });

  it("edits a grade plan draft", () => {
    const course = section("a", "1", {
      slots: [
        slot("m", { assignmentId: "as-1", teacherDisplayName: "Ana" }),
        slot("l"),
        slot("x", { inPlan: false, assignmentId: "as-2" }),
      ],
    });
    expect(planSubjectIds(course)).toEqual(["m", "l"]);
    expect(togglePlanSubject(["m", "l"], "l")).toEqual(["m"]);
    expect(togglePlanSubject(["m"], "q")).toEqual(["m", "q"]);
    expect(samePlan(["m", "l"], ["l", "m"])).toBe(true);
    expect(samePlan(["m"], ["l"])).toBe(false);
    expect(removedWithTeacher(course, ["l"]).map((item) => item.subjectId)).toEqual(["m"]);
  });

  it("formats labels", () => {
    expect(shiftLabel("Afternoon")).toBe("Vespertina");
    expect(shiftLabel("Other")).toBe("Other");
    expect(normalizePlanSearch(" Educación ")).toBe("educacion");
    expect(
      teacherLoadSummary([
        { sectionId: "a", subjectId: "1" },
        { sectionId: "a", subjectId: "2" },
        { sectionId: "b", subjectId: "1" },
      ]),
    ).toBe("3 materias · 2 cursos");
    expect(teacherLoadSummary([{ sectionId: "a", subjectId: "1" }])).toBe("1 materia · 1 curso");
  });
});

describe("teacher courses", () => {
  it("groups a teacher's assignments by course in order", () => {
    const courses = teacherCourses([
      { id: "1", sectionId: "a", gradeLevelName: "3.º", sectionCode: "A" },
      { id: "2", sectionId: "b", gradeLevelName: "4.º", sectionCode: "B" },
      { id: "3", sectionId: "a", gradeLevelName: "3.º", sectionCode: "A" },
    ]);
    expect(courses.map((course) => course.title)).toEqual(["3.º A", "4.º B"]);
    expect(courses[0].assignments.map((item) => item.id)).toEqual(["1", "3"]);
  });
});

describe("technical classes", () => {
  const technical = {
    sectionId: null,
    sectionCode: null,
    technicalGroupId: "group",
    technicalTrackName: "Informática",
    gradeLevelName: "4.º de Secundaria",
  };

  it("names the class after its track and short grade", () => {
    expect(assignmentClassTitle(technical)).toBe("Informática 4.º");
    expect(
      assignmentClassTitle({
        sectionId: "a",
        sectionCode: "A",
        gradeLevelName: "4.º de Secundaria",
      }),
    ).toBe("4.º de Secundaria A");
    const group = { ...technical, technicalTrackId: "t", gradeLevelId: "g" };
    expect(technicalGroupTitle(group)).toBe("Informática 4.º");
    expect(technicalGroupKey(group)).toBe("t:g");
  });

  it("counts a technical class as one more course of the teacher", () => {
    const rows = [
      { ...technical, id: "1", subjectId: "red" },
      { ...technical, id: "2", subjectId: "sop" },
      { id: "3", sectionId: "a", sectionCode: "A", gradeLevelName: "3.º", subjectId: "mat" },
    ];
    expect(teacherLoadSummary(rows)).toBe("3 materias · 2 cursos");
    expect(teacherCourses(rows).map((course) => course.title)).toEqual([
      "Informática 4.º",
      "3.º A",
    ]);
  });

  it("describes the coverage in modules", () => {
    expect(technicalCoverageSentence({ plannedCount: 2, coveredCount: 2 })).toBe(
      "2/2 módulos con docente",
    );
    expect(technicalCoverageSentence({ plannedCount: 1, coveredCount: 0 })).toBe(
      "0/1 módulo con docente",
    );
    expect(
      describeTechnicalBoard({ groupsCount: 0, missingAssignments: 0, groupsWithoutPlan: 0 }).tone,
    ).toBe("neutral");
    expect(
      describeTechnicalBoard({ groupsCount: 3, missingAssignments: 2, groupsWithoutPlan: 1 }),
    ).toEqual({ tone: "warning", text: "2 módulos sin docente · 1 técnica sin plan" });
    expect(
      describeTechnicalBoard({ groupsCount: 3, missingAssignments: 0, groupsWithoutPlan: 0 }).tone,
    ).toBe("success");
  });
});
