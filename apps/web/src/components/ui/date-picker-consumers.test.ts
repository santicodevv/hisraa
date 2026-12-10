import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useForm, type UseFormReturn } from "react-hook-form";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DatePickerProps } from "./date-picker";
import { AcademicYearFields } from "@/features/school/academic/components/academic-year-fields";
import type { AcademicState } from "@/features/school/academic/hooks/use-academic-workspace";
import type { CreateAcademicYearFormValues } from "@/features/school/academic/schemas/academic-schemas";
import { StudentCreateForm } from "@/features/school/students/components/student-create-form";
import type { ReturnTypeOfStudents } from "@/features/school/students/hooks/use-students-workspace";
import type {
  CreateStudentFormValues,
  CreateGuardianFormValues,
} from "@/features/school/students/schemas/students-schemas";
import { EvaluationFilters } from "@/features/school/evaluations/components/evaluation-filters";
import type { EvaluationsState } from "@/features/school/evaluations/hooks/use-evaluations-workspace";
import { AttendanceWorkspace } from "@/features/school/attendance/components/attendance-workspace";
import { attendanceData } from "@/features/school/attendance/tests/attendance-test-data";
import { SubscriptionForm } from "@/features/subscriptions/components/subscription-form";
import type { SubscriptionValues } from "@/features/subscriptions/schemas/subscription-schemas";

const mocks = vi.hoisted(() => ({
  pickers: [] as DatePickerProps[],
  courses: vi.fn(),
  overview: vi.fn(),
}));
vi.mock("./date-picker", () => ({
  DatePicker: (props: DatePickerProps) => {
    mocks.pickers.push(props);
    return createElement(
      "button",
      { id: props.id, type: "button", "aria-label": props["aria-label"] },
      "Seleccionar fecha",
    );
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/features/school/attendance/api/attendance-api", () => ({
  fetchAttendanceCourses: mocks.courses,
  fetchTeacherAttendance: mocks.overview,
  saveTeacherAttendance: vi.fn(),
}));

function picker(label: string) {
  const value = mocks.pickers.find((item) => item["aria-label"] === label);
  if (!value) throw new Error(`Falta el calendario ${label}.`);
  return value;
}

beforeEach(() => {
  mocks.pickers.length = 0;
  vi.clearAllMocks();
});

describe("integración de calendarios propios", () => {
  it("el año escolar conserva fechas ISO, Controller y errores asociados", () => {
    let form!: UseFormReturn<CreateAcademicYearFormValues>;
    function Harness() {
      form = useForm<CreateAcademicYearFormValues>({
        defaultValues: {
          code: "2026-2027",
          name: "Año escolar",
          startDate: "2026-08-17",
          endDate: "2027-06-25",
        },
      });
      return createElement(AcademicYearFields, {
        state: { yearForm: form, isPending: false } as AcademicState,
      });
    }
    renderToStaticMarkup(createElement(Harness));
    expect(picker("Fecha de inicio")).toMatchObject({
      name: "startDate",
      value: "2026-08-17",
      disabled: false,
    });
    expect(picker("Fecha de cierre")).toMatchObject({ name: "endDate", value: "2027-06-25" });
    picker("Fecha de inicio").onValueChange("2026-08-18");
    picker("Fecha de inicio").onBlur?.();
    expect(form.getValues("startDate")).toBe("2026-08-18");
    expect(form.getFieldState("startDate")).toMatchObject({ isDirty: true, isTouched: true });
    expect(picker("Fecha de inicio").ref).toEqual(expect.any(Function));
    form.reset({
      code: "2027-2028",
      name: "Otro año",
      startDate: "2027-08-16",
      endDate: "2028-06-23",
    });
    mocks.pickers.length = 0;
    renderToStaticMarkup(
      createElement(AcademicYearFields, {
        state: { yearForm: form, isPending: true } as AcademicState,
      }),
    );
    expect(picker("Fecha de inicio")).toMatchObject({ value: "2027-08-16", disabled: true });
    expect(picker("Fecha de cierre").value).toBe("2028-06-23");
  });

  it("nacimiento conserva el límite existente y la conexión al formulario", () => {
    let form!: UseFormReturn<CreateStudentFormValues>;
    function Harness() {
      form = useForm<CreateStudentFormValues>({
        defaultValues: {
          studentCode: "QA-001",
          firstName: "Ana",
          lastName: "Pérez",
          birthDate: "2016-05-14",
          sigerdExternalId: "",
        },
      });
      const guardianForm = useForm<CreateGuardianFormValues>();
      return createElement(StudentCreateForm, {
        state: {
          studentForm: form,
          guardianForm,
          isPending: false,
          closeCreatePanel: vi.fn(),
          registerCreatePanelExit: vi.fn(),
          submitCreateStudent: vi.fn(),
        } as unknown as ReturnTypeOfStudents,
      });
    }
    renderToStaticMarkup(createElement(Harness));
    const birth = picker("Fecha de nacimiento");
    expect(birth).toMatchObject({ name: "birthDate", min: "1995-01-01", value: "2016-05-14" });
    birth.onValueChange("2016-05-15");
    birth.onBlur?.();
    expect(form.getValues("birthDate")).toBe("2016-05-15");
    expect(form.getFieldState("birthDate")).toMatchObject({ isDirty: true, isTouched: true });
  });

  it("el filtro histórico envía la fecha ISO sin transformaciones y respeta carga", () => {
    const onDate = vi.fn();
    renderToStaticMarkup(
      createElement(EvaluationFilters, {
        area: "attendance",
        state: {
          academicYears: [],
          availableSections: [],
          selectedAcademicYearId: "",
          selectedSectionId: "",
          isLoadingFilters: true,
          selectedDate: "2026-12-03",
          handleDateChange: onDate,
        } as unknown as EvaluationsState,
      }),
    );
    const date = picker("Fecha de evaluación de asistencia");
    expect(date).toMatchObject({ disabled: true, value: "2026-12-03" });
    date.onValueChange("2026-12-02");
    expect(onDate).toHaveBeenCalledWith("2026-12-02");
  });

  it("Asistencia conserva fecha seleccionada y máximo recibido del servidor", () => {
    const data = attendanceData();
    renderToStaticMarkup(createElement(AttendanceWorkspace, { data }));
    expect(picker("Fecha de asistencia")).toMatchObject({
      value: data.attendanceDate,
      max: data.today,
      disabled: false,
    });
  });

  it("suscripción conserva fecha y hora local, validación Controller y estado bloqueado", () => {
    let form!: UseFormReturn<SubscriptionValues>;
    function Harness() {
      form = useForm<SubscriptionValues>({
        defaultValues: {
          planVersionId: "",
          startsAtUtc: "2026-12-03T09:15",
          endsAtUtc: "2027-01-03T10:45",
          status: "Active",
          reason: "Prueba",
        },
      });
      return createElement(SubscriptionForm, {
        form,
        plans: [],
        modules: [],
        overrides: {},
        onOverride: vi.fn(),
        busy: true,
        onSubmit: vi.fn(),
      });
    }
    renderToStaticMarkup(createElement(Harness));
    const start = picker("Inicio (hora local)");
    expect(start).toMatchObject({
      type: "datetime-local",
      value: "2026-12-03T09:15",
      disabled: true,
    });
    expect(picker("Fin exclusivo (hora local)").value).toBe("2027-01-03T10:45");
    start.onValueChange("2026-12-04T11:30");
    start.onBlur?.();
    expect(form.getValues("startsAtUtc")).toBe("2026-12-04T11:30");
    expect(form.getFieldState("startsAtUtc")).toMatchObject({ isDirty: true, isTouched: true });
  });
});
