"use client";

import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useSchoolDialog } from "@/features/school/hooks/use-school-dialog";
import { useSchoolPanelMotion } from "@/features/school/hooks/use-school-panel-motion";
import type { MembersWorkspaceState } from "../hooks/use-members-workspace";

interface MemberConfirmDialogProps {
  state: MembersWorkspaceState;
}

export function MemberConfirmDialog({ state }: MemberConfirmDialogProps) {
  const member = state.memberToRevoke;
  const invitation = state.invitationToRevoke;
  const open = Boolean(member || invitation);
  const busy = Boolean(state.revokingMember || state.busyInvitationId);

  const onCancel = member ? state.cancelRevokeMember : state.cancelRevokeInvitation;
  const onConfirm = member ? state.confirmRevokeMember : state.confirmRevokeInvitation;

  const ref = useSchoolDialog(open);
  const { closing, requestClose } = useSchoolPanelMotion(ref, true, onCancel, busy);

  if (!open) return null;

  return (
    <Dialog
      ref={ref}
      data-closing={closing || undefined}
      aria-labelledby="member-confirm-title"
      aria-describedby="member-confirm-detail"
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
    >
      <div className="space-y-5" inert={closing} aria-busy={busy || closing}>
        <h2 id="member-confirm-title" className="text-school-section">
          {member ? "Quitar acceso al colegio" : "Revocar invitación"}
        </h2>
        <p className="text-school-body font-semibold">
          {member ? `${member.displayName} · ${member.email}` : invitation?.email}
        </p>
        <p
          id="member-confirm-detail"
          className="text-school-button text-school-secondary leading-5.5"
        >
          {member
            ? "Esta persona dejará de tener acceso al portal del colegio. Su historial académico y de actividad se conserva."
            : "El enlace enviado dejará de funcionar inmediatamente. Podrás enviar una nueva invitación cuando lo necesites."}
        </p>
        <div className="flex justify-end gap-3">
          <Button variant="outline" disabled={busy || closing} onClick={requestClose}>
            Cancelar
          </Button>
          <Button variant="destructive" disabled={busy || closing} onClick={onConfirm}>
            {busy
              ? member
                ? "Retirando…"
                : "Revocando…"
              : member
                ? "Quitar acceso"
                : "Revocar invitación"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
