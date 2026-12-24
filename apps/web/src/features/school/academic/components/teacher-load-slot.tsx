import { ArrowLeftRight, Plus, UserMinus, X } from "lucide-react";
import { Select } from "@/components/ui/select";
import { useTechnicalHidden } from "../../modules/technical-module-context";
import { getInitials } from "../schemas/academic-schemas";
import { slotKey, type TeacherLoadSlotDto } from "../schemas/teacher-load";
import type { LoadClass, LoadSlotControls } from "../hooks/use-load-board";
import type { AcademicState } from "../hooks/use-academic-workspace";
import { SlotActionMenu } from "./slot-action-menu";
import styles from "./teacher-load.module.css";

/** Una materia de un curso, o un módulo de una clase técnica, con su docente. */
export function TeacherLoadSlot({
  target,
  slot,
  index,
  board,
  state: s,
  teachers,
  canManage,
  showTechnicalTag = true,
  onAssign,
}: {
  target: LoadClass;
  slot: TeacherLoadSlotDto;
  index: number;
  board: LoadSlotControls;
  state: AcademicState;
  teachers: ReadonlyArray<{ value: string; label: string }>;
  canManage: boolean;
  showTechnicalTag?: boolean;
  onAssign: (teacherId: string) => void;
}) {
  const technicalHidden = useTechnicalHidden();
  const key = slotKey(target.id, slot.subjectId);
  const busy = board.busyKey === key;
  const picking = board.picking === key;
  const editable = canManage && board.editable;
  const where = `${slot.subjectName} de ${target.title}`;
  return (
    <li
      className={styles.slot}
      data-busy={busy}
      aria-busy={busy}
      style={{ animationDelay: `${Math.min(index, 12) * 18}ms` }}
    >
      <span className={styles.slotSubject}>
        {slot.subjectName}
        {slot.isTechnical && showTechnicalTag && !technicalHidden && (
          <span className={styles.tag}>Técnica</span>
        )}
        {!slot.inPlan && (
          <span className={styles.tag} data-tone="warning">
            Fuera del plan
          </span>
        )}
      </span>

      {slot.assignmentId && slot.teacherDisplayName ? (
        <>
          <span className={styles.teacher}>
            <span className={styles.avatar} aria-hidden="true">
              {getInitials(slot.teacherDisplayName)}
            </span>
            <span>{slot.teacherDisplayName}</span>
          </span>
          {editable && (
            <SlotActionMenu
              label={`Opciones de ${where}`}
              items={[
                {
                  key: "change",
                  label: "Cambiar docente",
                  icon: <ArrowLeftRight size={15} aria-hidden="true" />,
                  disabled: s.teacherChange.isSaving,
                  onSelect: () =>
                    s.teacherChange.request({
                      id: slot.assignmentId!,
                      label: where,
                      currentTeacherName: slot.teacherDisplayName ?? "",
                      currentTeacherMembershipId: slot.teacherMembershipId!,
                    }),
                },
                {
                  key: "remove",
                  label: "Retirar docente",
                  icon: <UserMinus size={15} aria-hidden="true" />,
                  danger: true,
                  disabled: s.deletion.isDeleting,
                  onSelect: () =>
                    s.deletion.request({
                      kind: "assignment",
                      id: slot.assignmentId!,
                      label: `${where} a ${slot.teacherDisplayName}`,
                    }),
                },
              ]}
            />
          )}
        </>
      ) : !editable ? (
        <span className={styles.missing}>Sin docente</span>
      ) : picking ? (
        <span className={styles.picker}>
          <Select
            aria-label={`Docente para ${where}`}
            value=""
            options={teachers}
            onValueChange={(teacherId) => {
              if (teacherId) onAssign(teacherId);
            }}
            placeholder={teachers.length ? "Elige un docente" : "No hay docentes activos"}
            searchable
            searchPlaceholder="Buscar docente…"
            disabled={busy || teachers.length === 0}
          />
          <button
            type="button"
            className={styles.iconAction}
            aria-label="Cancelar"
            disabled={busy}
            onClick={board.stopPicking}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </span>
      ) : (
        <button
          type="button"
          className={styles.assign}
          disabled={Boolean(board.busyKey)}
          onClick={() => board.startPicking(target.id, slot.subjectId)}
          aria-label={`Asignar docente a ${where}`}
        >
          <Plus size={14} aria-hidden="true" />
          Asignar docente
        </button>
      )}
    </li>
  );
}
