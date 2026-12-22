"use client";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { usePanelExitRegistration } from "../../hooks/use-school-panel-motion";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  filterStudents,
  type StudentStatusFilter as StudentFilter,
} from "../schemas/student-directory";
import { useTechnicalHidden } from "../../modules/technical-module-context";
import { localizeTechnicalEnrollmentProblem } from "../../technical-tracks/schemas/technical-enrollment-schemas";
import {
  activateStudent,
  createGuardian,
  createStudent,
  deactivateStudent,
  enrollStudent,
  fetchEnrollmentsOverview,
  fetchStudentDirectoryOverview,
  linkStudentGuardian,
  unlinkStudentGuardian,
  transferStudentSection,
  updateGuardian,
  updateStudent,
  withdrawEnrollment,
} from "@/features/school/students/api/students-api";
import {
  createGuardianSchema,
  createStudentSchema,
  enrollStudentSchema,
  toEnrollRequest,
  linkStudentGuardianSchema,
  transferStudentSectionSchema,
  updateStudentSchema,
  type CreateGuardianFormValues,
  type CreateStudentFormValues,
  type EnrollStudentFormValues,
  type LinkStudentGuardianFormValues,
  type TransferStudentSectionFormValues,
  type UpdateStudentFormValues,
} from "@/features/school/students/schemas/students-schemas";
import type {
  EnrollmentsOverviewDto,
  GuardianDto,
  ProblemDetails,
  StudentDirectoryOverviewDto,
  StudentDto,
  StudentEnrollmentDto,
} from "@/lib/api/types";

export type StudentsWorkspaceView = "directory" | "enrollments" | "guardians";

export type StudentsDrawerKind =
  "student" | "edit-student" | "guardian" | "link-guardian" | "enroll" | "transfer" | null;

export type StudentStatusFilter = StudentFilter;

export interface StudentsFeedbackState {
  tone: "success" | "error";
  title: string;
  detail?: string;
  studentId?: string;
  status?: number;
  type?: string;
  errors?: Record<string, string[]>;
}

interface UseStudentsWorkspaceParams {
  initialDirectory: StudentDirectoryOverviewDto;
  initialEnrollments: EnrollmentsOverviewDto;
  initialProblem: ProblemDetails | null;
  csrfToken: string;
  studentId?: string;
  canReadStudents?: boolean;
  canReadEnrollments?: boolean;
  directoryAvailable?: boolean;
  enrollmentsAvailable?: boolean;
}

export function useStudentsWorkspace({
  initialDirectory,
  initialEnrollments,
  initialProblem,
  csrfToken,
  studentId,
  canReadStudents = false,
  canReadEnrollments = false,
  directoryAvailable: initialDirectoryAvailable = false,
  enrollmentsAvailable: initialEnrollmentsAvailable = false,
}: UseStudentsWorkspaceParams) {
  const router = useRouter();
  const linkGuardianButtonId = useId();
  const focusLinkGuardianAfterUnlink = useRef(false);
  const { register: registerCreatePanelExit, waitForExit: animateCreatePanelExit } =
    usePanelExitRegistration();
  const { register: registerConfirmationExit, waitForExit: animateConfirmationExit } =
    usePanelExitRegistration();
  const searchParams = useSearchParams();
  const technicalHidden = useTechnicalHidden();
  const [directory, setDirectory] = useState<StudentDirectoryOverviewDto>(initialDirectory);
  const [enrollmentsOverview, setEnrollmentsOverview] =
    useState<EnrollmentsOverviewDto>(initialEnrollments);
  const [problem, setProblem] = useState<ProblemDetails | null>(initialProblem);
  const [feedback, setFeedback] = useState<StudentsFeedbackState | null>(null);
  useSchoolFeedback(feedback);
  const [activeView, setActiveView] = useState<StudentsWorkspaceView>("directory");
  const [openDrawer, setOpenDrawer] = useState<StudentsDrawerKind>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    () => studentId ?? initialDirectory.students[0]?.id ?? null,
  );
  const [studentSearchQuery, setStudentSearchQuery] = useState(searchParams.get("q") ?? "");
  const [studentStatusFilter, setStudentStatusFilter] = useState<StudentStatusFilter>(
    (["active", "inactive", "unassigned", ...(technicalHidden ? [] : ["no-track"])].includes(
      searchParams.get("status") ?? "",
    )
      ? searchParams.get("status")
      : "all") as StudentStatusFilter,
  );
  const [selectedSectionFilterId, setSelectedSectionFilterId] = useState<string>("all");
  const [transferringEnrollment, setTransferringEnrollment] = useState<StudentEnrollmentDto | null>(
    null,
  );
  const [editingStudent, setEditingStudent] = useState<StudentDto | null>(null);
  const [editingGuardian, setEditingGuardian] = useState<GuardianDto | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [directoryAvailable, setDirectoryAvailable] = useState(initialDirectoryAvailable);
  const [enrollmentsAvailable, setEnrollmentsAvailable] = useState(initialEnrollmentsAvailable);
  const [confirmation, setConfirmation] = useState<
    | { kind: "student"; id: string; name: string; active: boolean }
    | { kind: "withdraw"; id: string; name: string }
    | { kind: "unlink-guardian"; id: string; studentId: string; name: string }
    | null
  >(null);

  useEffect(() => {
    if (!isPending && focusLinkGuardianAfterUnlink.current) {
      focusLinkGuardianAfterUnlink.current = false;
      document.getElementById(linkGuardianButtonId)?.focus({ preventScroll: true });
    }
  }, [isPending, linkGuardianButtonId]);

  useEffect(() => {
    if (window.location.pathname !== "/students") return;
    const query = new URLSearchParams(window.location.search);
    if (studentSearchQuery) query.set("q", studentSearchQuery);
    else query.delete("q");
    if (studentStatusFilter !== "all") query.set("status", studentStatusFilter);
    else query.delete("status");
    window.history.replaceState(null, "", "/students" + (query.size ? "?" + query.toString() : ""));
  }, [studentSearchQuery, studentStatusFilter]);

  const availableSections = useMemo(() => {
    return enrollmentsOverview.sectionCapacities.filter(
      (section) => !section.isAcademicYearClosed && section.availableSeats > 0,
    );
  }, [enrollmentsOverview.sectionCapacities]);

  const studentForm = useForm<CreateStudentFormValues>({
    resolver: zodResolver(createStudentSchema),
    defaultValues: {
      studentCode: "",
      firstName: "",
      lastName: "",
      birthDate: "",
      sigerdExternalId: "",
      sex: "Unspecified",
      nationality: "Dominicana",
      birthPlace: "",
      nationalIdNumber: "",
      birthCertificateReference: "",
      province: "",
      municipality: "",
      sector: "",
      streetAddress: "",
    },
  });

  const editStudentForm = useForm<UpdateStudentFormValues>({
    resolver: zodResolver(updateStudentSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      birthDate: "",
      sigerdExternalId: "",
      sex: "Unspecified",
      nationality: "Dominicana",
      birthPlace: "",
      nationalIdNumber: "",
      birthCertificateReference: "",
      province: "",
      municipality: "",
      sector: "",
      streetAddress: "",
    },
  });

  const guardianForm = useForm<CreateGuardianFormValues>({
    resolver: zodResolver(createGuardianSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phoneNumber: "",
      nationalIdNumber: "",
      secondaryPhoneNumber: "",
      occupation: "",
      workplace: "",
    },
  });

  const linkGuardianForm = useForm<LinkStudentGuardianFormValues>({
    resolver: zodResolver(linkStudentGuardianSchema),
    defaultValues: {
      guardianId: "",
      relationshipType: "Madre",
      hasAcademicAccess: true,
      hasFinancialResponsibility: false,
      hasPickupAuthorization: true,
    },
  });

  const enrollForm = useForm<EnrollStudentFormValues>({
    resolver: zodResolver(enrollStudentSchema),
    defaultValues: {
      studentId: initialDirectory.students[0]?.id ?? "",
      sectionId: initialEnrollments.sectionCapacities[0]?.sectionId ?? "",
    },
  });

  const transferForm = useForm<TransferStudentSectionFormValues>({
    resolver: zodResolver(transferStudentSectionSchema),
    defaultValues: {
      targetSectionId: "",
    },
  });

  const refreshAll = useCallback(async () => {
    const [dirRes, enrRes] = await Promise.all([
      canReadStudents ? fetchStudentDirectoryOverview() : Promise.resolve(null),
      canReadEnrollments ? fetchEnrollmentsOverview() : Promise.resolve(null),
    ]);
    setProblem(null);
    if (dirRes?.ok) {
      setDirectory(dirRes.data);
      setDirectoryAvailable(true);
    } else if (dirRes) {
      setProblem(dirRes.problem);
      setDirectoryAvailable(false);
    }
    if (enrRes?.ok) {
      setEnrollmentsOverview(enrRes.data);
      setEnrollmentsAvailable(true);
    } else if (enrRes) {
      setProblem(enrRes.problem);
      setEnrollmentsAvailable(false);
    }
  }, [canReadStudents, canReadEnrollments]);

  const handleRefresh = useCallback(() => {
    startTransition(async () => {
      if (canReadStudents || canReadEnrollments) await refreshAll();
      router.refresh();
    });
  }, [canReadStudents, canReadEnrollments, refreshAll, router]);

  const filteredStudents = useMemo(
    () => filterStudents(directory.students, studentSearchQuery, studentStatusFilter),
    [directory.students, studentSearchQuery, studentStatusFilter],
  );

  const selectedStudent = useMemo(() => {
    if (selectedStudentId) {
      const match = directory.students.find((s) => s.id === selectedStudentId);
      if (match) {
        return match;
      }
    }
    return studentId ? null : (filteredStudents[0] ?? directory.students[0] ?? null);
  }, [directory.students, filteredStudents, selectedStudentId, studentId]);

  const filteredEnrollments = useMemo(() => {
    if (selectedSectionFilterId === "all") {
      return enrollmentsOverview.enrollments;
    }
    return enrollmentsOverview.enrollments.filter(
      (item) => item.sectionId === selectedSectionFilterId,
    );
  }, [enrollmentsOverview.enrollments, selectedSectionFilterId]);

  const toggleDrawer = useCallback(
    (drawer: Exclude<StudentsDrawerKind, null>) => {
      setFeedback(null);
      setEditingStudent(null);
      setEditingGuardian(null);
      if (drawer === "guardian") {
        guardianForm.reset({
          fullName: "",
          email: "",
          phoneNumber: "",
          nationalIdNumber: "",
          secondaryPhoneNumber: "",
          occupation: "",
          workplace: "",
        });
      }
      setOpenDrawer((current) => {
        const next = current === drawer ? null : drawer;
        if (next === "enroll" && selectedStudent) {
          enrollForm.setValue("studentId", selectedStudent.id);
          if (!enrollForm.getValues("sectionId") && availableSections[0]?.sectionId) {
            enrollForm.setValue("sectionId", availableSections[0].sectionId);
          }
        }
        return next;
      });
    },
    [availableSections, enrollForm, guardianForm, selectedStudent],
  );

  const openEditStudent = useCallback(
    (student: StudentDto) => {
      setFeedback(null);
      setEditingStudent(student);
      editStudentForm.reset({
        firstName: student.firstName,
        lastName: student.lastName,
        birthDate: student.birthDate,
        sigerdExternalId: student.sigerdExternalId ?? "",
        sex: student.sex ?? "Unspecified",
        nationality: student.nationality ?? "Dominicana",
        birthPlace: student.birthPlace ?? "",
        nationalIdNumber: student.nationalIdNumber ?? "",
        birthCertificateReference: student.birthCertificateReference ?? "",
        province: student.province ?? "",
        municipality: student.municipality ?? "",
        sector: student.sector ?? "",
        streetAddress: student.streetAddress ?? "",
      });
      setOpenDrawer("edit-student");
    },
    [editStudentForm],
  );

  const openEditGuardian = useCallback(
    (guardian: GuardianDto) => {
      setFeedback(null);
      setEditingGuardian(guardian);
      guardianForm.reset({
        fullName: guardian.fullName,
        email: guardian.email ?? "",
        phoneNumber: guardian.phoneNumber ?? "",
        nationalIdNumber: guardian.nationalIdNumber ?? "",
        secondaryPhoneNumber: guardian.secondaryPhoneNumber ?? "",
        occupation: guardian.occupation ?? "",
        workplace: guardian.workplace ?? "",
      });
      setOpenDrawer("guardian");
    },
    [guardianForm],
  );

  const openQuickEnrollForStudent = useCallback(
    (studentId: string) => {
      setFeedback(null);
      setSelectedStudentId(studentId);
      enrollForm.setValue("studentId", studentId);
      if (availableSections[0]?.sectionId) {
        enrollForm.setValue("sectionId", availableSections[0].sectionId);
      }
      setOpenDrawer("enroll");
    },
    [availableSections, enrollForm],
  );

  const openTransferForEnrollment = useCallback(
    (enrollment: StudentEnrollmentDto) => {
      setFeedback(null);
      setTransferringEnrollment(enrollment);
      const candidateSection = availableSections.find(
        (section) =>
          section.academicYearId === enrollment.academicYearId &&
          section.sectionId !== enrollment.sectionId,
      );
      transferForm.setValue("targetSectionId", candidateSection?.sectionId ?? "");
      setOpenDrawer("transfer");
    },
    [availableSections, transferForm],
  );

  const submitCreateStudent = studentForm.handleSubmit((values) => {
    setFeedback(null);
    startTransition(async () => {
      const result = await createStudent(
        {
          studentCode: values.studentCode,
          firstName: values.firstName,
          lastName: values.lastName,
          birthDate: values.birthDate,
          sigerdExternalId: values.sigerdExternalId || null,
          sex: values.sex || "Unspecified",
          nationality: values.nationality || null,
          birthPlace: values.birthPlace || null,
          nationalIdNumber: values.nationalIdNumber || null,
          birthCertificateReference: values.birthCertificateReference || null,
          province: values.province || null,
          municipality: values.municipality || null,
          sector: values.sector || null,
          streetAddress: values.streetAddress || null,
        },
        csrfToken,
      );

      if (result.ok) {
        setConfirmation(null);
        setFeedback({
          tone: "success",
          title: `Expediente ${result.data.studentCode} creado`,
          detail: `${result.data.fullName} quedó registrado en el padrón permanente del colegio.`,
          studentId: result.data.id,
        });
        setSelectedStudentId(result.data.id);
        if (!(await animateCreatePanelExit())) return;
        setOpenDrawer(null);
        studentForm.reset({
          studentCode: "",
          firstName: "",
          lastName: "",
          birthDate: values.birthDate,
          sigerdExternalId: "",
          sex: "Unspecified",
          nationality: "Dominicana",
          birthPlace: "",
          nationalIdNumber: "",
          birthCertificateReference: "",
          province: "",
          municipality: "",
          sector: "",
          streetAddress: "",
        });
        await refreshAll();
        if (window.location.pathname.endsWith("/new"))
          router.replace("/students?created=" + result.data.id);
      } else {
        setFeedback({
          tone: "error",
          ...result.problem,
          title: result.problem.title,
          status: result.status,
          detail: result.problem.detail,
        });
      }
    });
  });

  const submitUpdateStudent = editStudentForm.handleSubmit((values) => {
    if (!editingStudent) return;
    setFeedback(null);
    startTransition(async () => {
      const result = await updateStudent(
        editingStudent.id,
        {
          firstName: values.firstName,
          lastName: values.lastName,
          birthDate: values.birthDate,
          sigerdExternalId: values.sigerdExternalId || null,
          sex: values.sex || "Unspecified",
          nationality: values.nationality || null,
          birthPlace: values.birthPlace || null,
          nationalIdNumber: values.nationalIdNumber || null,
          birthCertificateReference: values.birthCertificateReference || null,
          province: values.province || null,
          municipality: values.municipality || null,
          sector: values.sector || null,
          streetAddress: values.streetAddress || null,
        },
        csrfToken,
      );

      if (result.ok) {
        setFeedback({
          tone: "success",
          title: `Expediente ${result.data.studentCode} actualizado`,
          detail: `Los datos de ${result.data.fullName} fueron guardados.`,
        });
        if (!(await animateCreatePanelExit())) return;
        setOpenDrawer(null);
        setEditingStudent(null);
        await refreshAll();
      } else {
        setFeedback({
          tone: "error",
          ...result.problem,
          title: result.problem.title,
          status: result.status,
          detail: result.problem.detail,
        });
      }
    });
  });

  const handleToggleStudentActive = useCallback(
    (studentId: string, studentCode: string, currentlyActive: boolean) => {
      setFeedback(null);
      setActionLoadingId(studentId);
      startTransition(async () => {
        const result = currentlyActive
          ? await deactivateStudent(studentId, csrfToken)
          : await activateStudent(studentId, csrfToken);
        setActionLoadingId(null);

        if (result.ok) {
          if (!(await animateConfirmationExit())) return;
          setConfirmation(null);
          setFeedback({
            tone: "success",
            title: currentlyActive
              ? `Expediente ${studentCode} desactivado`
              : `Expediente ${studentCode} reactivado`,
            detail: currentlyActive
              ? "El estudiante no podrá recibir nuevas matrículas mientras permanezca inactivo."
              : "El expediente estudiantil volvió a estar habilitado para matriculación.",
          });
          await refreshAll();
        } else {
          setFeedback({
            tone: "error",
            ...result.problem,
            title: result.problem.title,
            status: result.status,
            detail: result.problem.detail,
          });
        }
      });
    },
    [animateConfirmationExit, csrfToken, refreshAll],
  );

  const submitCreateGuardian = guardianForm.handleSubmit((values) => {
    setFeedback(null);
    const payload = {
      fullName: values.fullName,
      email: values.email?.trim() || null,
      phoneNumber: values.phoneNumber?.trim() || null,
      nationalIdNumber: values.nationalIdNumber?.trim() || null,
      secondaryPhoneNumber: values.secondaryPhoneNumber?.trim() || null,
      occupation: values.occupation?.trim() || null,
      workplace: values.workplace?.trim() || null,
    };
    const isEditing = Boolean(editingGuardian);
    const targetId = editingGuardian?.id ?? null;
    startTransition(async () => {
      const result = targetId
        ? await updateGuardian(targetId, payload, csrfToken)
        : await createGuardian(payload, csrfToken);

      if (result.ok) {
        setConfirmation(null);
        setFeedback({
          tone: "success",
          title: isEditing ? "Responsable familiar actualizado" : "Responsable familiar registrado",
          detail: result.data.email
            ? `${result.data.fullName} (${result.data.email}) ${isEditing ? "actualizado correctamente." : "ya puede vincularse a expedientes estudiantiles."}`
            : `${result.data.fullName} ${isEditing ? "actualizado correctamente." : "ya puede vincularse a expedientes estudiantiles."}`,
        });
        if (!isEditing) {
          linkGuardianForm.setValue("guardianId", result.data.id);
        }
        if (!(await animateCreatePanelExit())) return;
        setOpenDrawer(null);
        setEditingGuardian(null);
        guardianForm.reset({
          fullName: "",
          email: "",
          phoneNumber: "",
          nationalIdNumber: "",
          secondaryPhoneNumber: "",
          occupation: "",
          workplace: "",
        });
        await refreshAll();
        if (!isEditing && window.location.pathname.endsWith("/new")) {
          router.push("/guardians");
        }
      } else {
        setFeedback({
          tone: "error",
          ...result.problem,
          title: result.problem.title,
          status: result.status,
          detail: result.problem.detail,
        });
      }
    });
  });

  const submitLinkGuardian = linkGuardianForm.handleSubmit((values) => {
    if (!selectedStudent) {
      return;
    }
    setFeedback(null);
    startTransition(async () => {
      const result = await linkStudentGuardian(selectedStudent.id, values, csrfToken);
      if (result.ok) {
        setConfirmation(null);
        setFeedback({
          tone: "success",
          title: "Vínculo familiar establecido",
          detail: `${result.data.fullName} (${result.data.relationshipType}) quedó vinculado a ${selectedStudent.fullName}.`,
        });
        setOpenDrawer(null);
        await refreshAll();
      } else {
        setFeedback({
          tone: "error",
          ...result.problem,
          title: result.problem.title,
          status: result.status,
          detail: result.problem.detail,
        });
      }
    });
  });

  const submitEnrollStudent = enrollForm.handleSubmit((values) => {
    setFeedback(null);
    startTransition(async () => {
      const result = await enrollStudent(toEnrollRequest(values), csrfToken);
      if (result.ok) {
        setConfirmation(null);
        setFeedback({
          tone: "success",
          title: `Matrícula confirmada en ${result.data.gradeLevelCode}-${result.data.sectionCode}`,
          detail: `${result.data.studentFullName} (${result.data.studentCode}) ocupa un cupo activo en el año escolar ${result.data.academicYearCode}.`,
        });
        setOpenDrawer(null);
        await refreshAll();
      } else {
        const problem = localizeTechnicalEnrollmentProblem(result.problem);
        setFeedback({
          tone: "error",
          ...problem,
          title: problem.title,
          status: result.status,
          detail: problem.detail,
        });
      }
    });
  });

  const submitTransferSection = transferForm.handleSubmit((values) => {
    if (!transferringEnrollment) {
      return;
    }
    setFeedback(null);
    startTransition(async () => {
      const result = await transferStudentSection(transferringEnrollment.id, values, csrfToken);
      if (result.ok) {
        setConfirmation(null);
        setFeedback({
          tone: "success",
          title: "Traslado de sección completado",
          detail: `${result.data.studentFullName} fue reubicado en la sección ${result.data.gradeLevelCode}-${result.data.sectionCode}.`,
        });
        setTransferringEnrollment(null);
        setOpenDrawer(null);
        await refreshAll();
      } else {
        setFeedback({
          tone: "error",
          ...result.problem,
          title: result.problem.title,
          status: result.status,
          detail: result.problem.detail,
        });
      }
    });
  });

  const handleWithdrawEnrollment = useCallback(
    (enrollmentId: string, studentFullName: string) => {
      setFeedback(null);
      setActionLoadingId(enrollmentId);
      startTransition(async () => {
        const result = await withdrawEnrollment(enrollmentId, csrfToken);
        setActionLoadingId(null);

        if (result.ok) {
          if (!(await animateConfirmationExit())) return;
          setConfirmation(null);
          setFeedback({
            tone: "success",
            title: "Matrícula retirada",
            detail: `Se liberó el cupo de aula correspondiente a ${studentFullName}.`,
          });
          await refreshAll();
        } else {
          setFeedback({
            tone: "error",
            ...result.problem,
            title: result.problem.title,
            status: result.status,
            detail: result.problem.detail,
          });
        }
      });
    },
    [animateConfirmationExit, csrfToken, refreshAll],
  );

  const handleUnlinkGuardian = useCallback(
    (studentId: string, guardianId: string, guardianName: string) => {
      setFeedback(null);
      setActionLoadingId(guardianId);
      startTransition(async () => {
        const result = await unlinkStudentGuardian(studentId, guardianId, csrfToken);
        setActionLoadingId(null);
        if (!result.ok) {
          setFeedback({
            tone: "error",
            ...result.problem,
            title: result.problem.title,
            status: result.status,
            detail: result.problem.detail,
          });
          return;
        }
        if (!(await animateConfirmationExit())) return;
        setConfirmation(null);
        focusLinkGuardianAfterUnlink.current = true;
        setDirectory((current) => ({
          ...current,
          students: current.students.map((student) =>
            student.id === studentId
              ? {
                  ...student,
                  guardians: student.guardians.filter((g) => g.guardianId !== guardianId),
                }
              : student,
          ),
        }));
        if (linkGuardianForm.getValues("guardianId") === guardianId) {
          linkGuardianForm.resetField("guardianId", { defaultValue: "" });
        }
        setFeedback({
          tone: "success",
          title: "Responsable desvinculado",
          detail: `${guardianName} dejó de estar vinculado a este estudiante. Su registro y sus vínculos con otros estudiantes se conservan.`,
        });
        await refreshAll();
      });
    },
    [animateConfirmationExit, csrfToken, linkGuardianForm, refreshAll],
  );

  const metrics = useMemo(() => {
    const activeStudents = directory.students.filter((s) => s.isActive).length;
    const sigerdCount = directory.students.filter((s) => Boolean(s.sigerdExternalId)).length;
    const activeEnrollments = enrollmentsOverview.enrollments.filter(
      (e) => e.status === "Active",
    ).length;
    const totalCapacity = enrollmentsOverview.sectionCapacities.reduce(
      (acc, s) => acc + s.capacity,
      0,
    );
    const totalAvailableSeats = enrollmentsOverview.sectionCapacities.reduce(
      (acc, s) => acc + s.availableSeats,
      0,
    );

    return {
      totalStudents: directory.students.length,
      activeStudents,
      sigerdCount,
      guardiansCount: directory.guardians.length,
      activeEnrollments,
      totalCapacity,
      totalAvailableSeats,
    };
  }, [directory.guardians.length, directory.students, enrollmentsOverview]);

  const confirmationEnrollment =
    confirmation?.kind === "withdraw"
      ? enrollmentsOverview.enrollments.find((item) => item.id === confirmation.id)
      : undefined;
  const confirmationStudent =
    confirmation?.kind === "student"
      ? directory.students.find((item) => item.id === confirmation.id)
      : undefined;
  const confirmationContext = confirmationEnrollment
    ? `${confirmationEnrollment.gradeLevelName} ${confirmationEnrollment.sectionCode} · ${confirmationEnrollment.academicYearCode}`
    : confirmation?.kind === "unlink-guardian"
      ? (directory.students.find((student) => student.id === confirmation.studentId)?.fullName ??
        null)
      : (confirmationStudent?.studentCode ?? null);

  return {
    directoryAvailable,
    enrollmentsAvailable,
    canReadStudents,
    canReadEnrollments,
    confirmation,
    confirmationContext,
    createdStudent: directory.students.find(
      (student) => student.id === (feedback?.studentId ?? searchParams.get("created")),
    ),
    closeConfirmation: () => {
      if (!isPending) setConfirmation(null);
    },
    confirmAction: () => {
      if (!confirmation || isPending) return;
      if (confirmation.kind === "student")
        handleToggleStudentActive(confirmation.id, confirmation.name, confirmation.active);
      else if (confirmation.kind === "unlink-guardian")
        handleUnlinkGuardian(confirmation.studentId, confirmation.id, confirmation.name);
      else handleWithdrawEnrollment(confirmation.id, confirmation.name);
    },
    closeCreatePanel: () => {
      if (isPending) return;
      setOpenDrawer(null);
      setEditingStudent(null);
      setEditingGuardian(null);
      if (window.location.pathname.endsWith("/new"))
        router.replace(
          window.location.pathname.startsWith("/guardians") ? "/guardians" : "/students",
        );
    },
    registerCreatePanelExit,
    registerConfirmationExit,
    linkGuardianButtonId,
    directory,
    enrollmentsOverview,
    availableSections,
    problem,
    feedback,
    activeView,
    setActiveView,
    openDrawer,
    setOpenDrawer,
    editingStudent,
    editingGuardian,
    openEditStudent,
    openEditGuardian,
    toggleDrawer,
    selectedStudent,
    selectedStudentId,
    setSelectedStudentId,
    studentSearchQuery,
    setStudentSearchQuery,
    studentStatusFilter,
    setStudentStatusFilter,
    filteredStudents,
    selectedSectionFilterId,
    setSelectedSectionFilterId,
    filteredEnrollments,
    transferringEnrollment,
    setTransferringEnrollment,
    openQuickEnrollForStudent,
    openTransferForEnrollment,
    metrics,
    isPending,
    actionLoadingId,
    handleRefresh,
    csrfToken,
    refreshAll,
    handleToggleStudentActive: (id: string, name: string, active: boolean) =>
      setConfirmation({ kind: "student", id, name, active }),
    handleWithdrawEnrollment: (id: string, name: string) =>
      setConfirmation({ kind: "withdraw", id, name }),
    handleUnlinkGuardian: (studentId: string, guardianId: string, name: string) => {
      if (isPending) return;
      setFeedback(null);
      setConfirmation({ kind: "unlink-guardian", id: guardianId, studentId, name });
    },
    studentForm,
    submitCreateStudent,
    editStudentForm,
    submitUpdateStudent,
    guardianForm,
    submitCreateGuardian,
    linkGuardianForm,
    submitLinkGuardian,
    enrollForm,
    submitEnrollStudent,
    transferForm,
    submitTransferSection,
  };
}

export type ReturnTypeOfStudents = ReturnType<typeof useStudentsWorkspace>;
