"use client";

import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useSchoolDialog } from "@/features/school/hooks/use-school-dialog";
import { useSchoolPanelMotion } from "@/features/school/hooks/use-school-panel-motion";
import type { RoleDto } from "@/lib/api/types";

interface RoleDeleteDialogProps {
  role: RoleDto | null;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function RoleDeleteDialog({ role, deleting, onCancel, onConfirm }: RoleDeleteDialogProps) {
  const ref = useSchoolDialog(Boolean(role));
  const { closing, requestClose } = useSchoolPanelMotion(ref, true, onCancel, deleting);

  if (!role) return null;

  return (
    <Dialog
      ref={ref}
      data-closing={closing || undefined}
      aria-labelledby="role-delete-title"
      aria-describedby="role-delete-detail"
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
    >
      <div className="space-y-5" inert={closing} aria-busy={deleting || closing}>
        <h2 id="role-delete-title" className="text-school-section">
          Eliminar rol
        </h2>
        <p className="text-school-body font-semibold">{role.name}</p>
        <p id="role-delete-detail" className="text-school-button text-school-secondary leading-5.5">
          Esta acción eliminará el rol personalizado de forma permanente. Solo es posible eliminarlo
          si ninguna persona ni invitación pendiente lo tiene asignado.
        </p>
        <div className="flex justify-end gap-3">
          <Button variant="outline" disabled={deleting || closing} onClick={requestClose}>
            Cancelar
          </Button>
          <Button variant="destructive" disabled={deleting || closing} onClick={onConfirm}>
            {deleting ? "Eliminando…" : "Eliminar rol"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
