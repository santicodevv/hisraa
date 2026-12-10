"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createStaffInvitation,
  fetchSchoolMembers,
  fetchSchoolRoles,
  fetchStaffInvitations,
  resendStaffInvitation,
  revokeSchoolMember,
  revokeStaffInvitation,
  updateSchoolMemberRoles,
} from "@/features/school/api/school-api";
import { useSchoolFeedback } from "@/features/school/hooks/use-school-feedback";
import type {
  InstitutionStaffInvitationDto,
  MemberDto,
  ProblemDetails,
  RoleDto,
} from "@/lib/api/types";
import {
  filterMembers,
  getAssignableStaffRoles,
  getStaffRoles,
  isInvitationPending,
  parseMultiEmails,
  resolveMemberRoleIds,
} from "../schemas/members-schemas";

export type MembersWorkspaceTab = "people" | "invitations";

export interface InviteEmailResult {
  email: string;
  ok: boolean;
  error?: string;
  status?: number;
}

const PENDING_INVITATION_PATTERN = /invitaci[oó]n pendiente/i;
const ACTIVE_MEMBER_PATTERN = /acceso activo/i;

// Traduce el rechazo del backend a un mensaje accionable para el toast.
export function describeInviteFailure(result: InviteEmailResult): string {
  const error = result.error ?? "";
  if (PENDING_INVITATION_PATTERN.test(error))
    return `${result.email} ya tiene una invitación pendiente. Puedes reenviarla desde la pestaña Invitaciones.`;
  if (ACTIVE_MEMBER_PATTERN.test(error))
    return `${result.email} ya tiene acceso activo a este colegio.`;
  return error ? `${result.email}: ${error}` : `No se pudo invitar a ${result.email}.`;
}

interface UseMembersWorkspaceParams {
  initialMembers: MemberDto[];
  initialInvitations: InstitutionStaffInvitationDto[];
  initialRoles: RoleDto[];
  initialProblem: ProblemDetails | null;
  actorPermissions: string[];
  isAdmin: boolean;
  canManageMembers: boolean;
  csrfToken: string;
}

export function useMembersWorkspace({
  initialMembers,
  initialInvitations,
  initialRoles,
  initialProblem,
  actorPermissions,
  isAdmin,
  canManageMembers,
  csrfToken,
}: UseMembersWorkspaceParams) {
  const router = useRouter();
  const [members, setMembers] = useState<MemberDto[]>(initialMembers);
  const [invitations, setInvitations] =
    useState<InstitutionStaffInvitationDto[]>(initialInvitations);
  const [roles, setRoles] = useState<RoleDto[]>(initialRoles);
  const [problem, setProblem] = useState<ProblemDetails | null>(initialProblem);
  const [feedback, setFeedback] = useState<Parameters<typeof useSchoolFeedback>[0]>(null);
  useSchoolFeedback(feedback);

  const [activeTab, setActiveTab] = useState<MembersWorkspaceTab>("people");
  const [search, setSearch] = useState("");
  const [roleFilterId, setRoleFilterId] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  // Invite side panel state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [emailsInput, setEmailsInput] = useState("");
  const [inviteRoleIds, setInviteRoleIds] = useState<string[]>([]);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [inviteResults, setInviteResults] = useState<InviteEmailResult[]>([]);

  // Member detail / edit roles side panel state
  const [selectedMember, setSelectedMember] = useState<MemberDto | null>(null);
  const [editRoleIds, setEditRoleIds] = useState<string[]>([]);
  const [rolesError, setRolesError] = useState<string | null>(null);
  const [savingRoles, setSavingRoles] = useState(false);

  // Confirmation dialogs
  const [memberToRevoke, setMemberToRevoke] = useState<MemberDto | null>(null);
  const [revokingMember, setRevokingMember] = useState(false);
  const [invitationToRevoke, setInvitationToRevoke] =
    useState<InstitutionStaffInvitationDto | null>(null);
  const [busyInvitationId, setBusyInvitationId] = useState<string | null>(null);

  const staffRoles = useMemo(() => getStaffRoles(roles), [roles]);
  const assignableRoles = useMemo(
    () => getAssignableStaffRoles(roles, actorPermissions, isAdmin),
    [roles, actorPermissions, isAdmin],
  );
  const filteredMembers = useMemo(
    () => filterMembers(members, search, roleFilterId, roles),
    [members, search, roleFilterId, roles],
  );
  const pendingInvitationsCount = useMemo(
    () => invitations.filter((item) => isInvitationPending(item)).length,
    [invitations],
  );
  const parsedEmails = useMemo(() => parseMultiEmails(emailsInput), [emailsInput]);

  async function refreshAll() {
    setRefreshing(true);
    setProblem(null);

    const [membersRes, invitationsRes, rolesRes] = await Promise.all([
      fetchSchoolMembers(),
      canManageMembers ? fetchStaffInvitations() : Promise.resolve(null),
      fetchSchoolRoles(),
    ]);

    setRefreshing(false);

    if (membersRes.ok) {
      setMembers(membersRes.data);
    } else {
      setProblem(membersRes.problem);
    }

    if (invitationsRes?.ok) {
      setInvitations(invitationsRes.data);
    }

    if (rolesRes.ok) {
      setRoles(rolesRes.data);
    }

    router.refresh();
  }

  function openInvitePanel() {
    setEmailsInput("");
    setInviteRoleIds([]);
    setInviteError(null);
    setInviteResults([]);
    setInviteOpen(true);
  }

  function closeInvitePanel() {
    if (inviteSubmitting) return;
    setInviteOpen(false);
    setInviteError(null);
    setInviteResults([]);
  }

  function toggleInviteRole(roleId: string) {
    setInviteError(null);
    setInviteRoleIds((current) =>
      current.includes(roleId) ? current.filter((id) => id !== roleId) : [...current, roleId],
    );
  }

  async function submitInvitations() {
    setFeedback(null);
    setInviteError(null);
    setInviteResults([]);

    if (parsedEmails.valid.length === 0) {
      setInviteError("Introduce al menos un correo electrónico válido.");
      return;
    }
    if (parsedEmails.invalid.length > 0) {
      setInviteError(
        `Revisa los correos con formato inválido: ${parsedEmails.invalid.join(", ")}.`,
      );
      return;
    }
    if (inviteRoleIds.length === 0) {
      setInviteError("Selecciona al menos un rol para las personas invitadas.");
      return;
    }

    setInviteSubmitting(true);
    const results: InviteEmailResult[] = [];
    const createdInvitations: InstitutionStaffInvitationDto[] = [];

    for (const email of parsedEmails.valid) {
      const response = await createStaffInvitation({ email, roleIds: inviteRoleIds }, csrfToken);
      if (response.ok) {
        results.push({ email, ok: true });
        createdInvitations.push(response.data);
      } else {
        results.push({
          email,
          ok: false,
          error: response.problem.detail || response.problem.title || "No se pudo enviar.",
          status: response.status,
        });
      }
    }

    setInviteSubmitting(false);

    if (createdInvitations.length > 0) {
      const createdIds = new Set(createdInvitations.map((item) => item.id));
      setInvitations((current) => [
        ...createdInvitations,
        ...current.filter((item) => !createdIds.has(item.id)),
      ]);
      router.refresh();
    }

    const failed = results.filter((item) => !item.ok);
    if (failed.length === 0) {
      setInviteOpen(false);
      setEmailsInput("");
      setInviteRoleIds([]);
      setFeedback({
        tone: "success",
        title:
          results.length === 1 ? "Invitación enviada." : `${results.length} invitaciones enviadas.`,
      });
    } else {
      setInviteResults(results);
      const sentCount = results.length - failed.length;
      const [firstFailure] = failed;
      const detail =
        failed.length === 1 && firstFailure
          ? describeInviteFailure(firstFailure)
          : `${sentCount > 0 ? `Se enviaron ${sentCount} de ${results.length}. ` : ""}${failed.length} correos no se pudieron invitar; revisa el resultado en el panel.`;
      setFeedback({
        tone: "error",
        title:
          sentCount > 0
            ? `Se enviaron ${sentCount} de ${results.length} invitaciones.`
            : "No se pudieron enviar las invitaciones.",
        detail,
        status: firstFailure?.status ?? 400,
      });
    }
  }

  function openMemberDetail(member: MemberDto) {
    setSelectedMember(member);
    setEditRoleIds(resolveMemberRoleIds(member, roles));
    setRolesError(null);
  }

  function closeMemberDetail() {
    if (savingRoles) return;
    setSelectedMember(null);
    setRolesError(null);
  }

  function toggleMemberRole(roleId: string) {
    setRolesError(null);
    setEditRoleIds((current) =>
      current.includes(roleId) ? current.filter((id) => id !== roleId) : [...current, roleId],
    );
  }

  async function saveMemberRoles() {
    if (!selectedMember) return;
    setFeedback(null);
    setRolesError(null);

    if (editRoleIds.length === 0) {
      setRolesError("La persona debe tener al menos un rol asignado.");
      return;
    }

    setSavingRoles(true);
    const result = await updateSchoolMemberRoles(
      selectedMember.membershipId,
      { roleIds: editRoleIds },
      csrfToken,
    );
    setSavingRoles(false);

    if (!result.ok) {
      setFeedback({ tone: "error", ...result.problem, status: result.status });
      return;
    }

    const refreshed = await fetchSchoolMembers();
    if (refreshed.ok) {
      setMembers(refreshed.data);
    } else {
      const idToCode = new Map(roles.map((r) => [r.id, r.code]));
      setMembers((current) =>
        current.map((item) =>
          item.membershipId === selectedMember.membershipId
            ? {
                ...item,
                roleIds: editRoleIds,
                roles: editRoleIds
                  .map((id) => idToCode.get(id))
                  .filter((code): code is string => Boolean(code)),
              }
            : item,
        ),
      );
    }

    setSelectedMember(null);
    setFeedback({ tone: "success", title: "Roles actualizados." });
    router.refresh();
  }

  function requestRevokeMember(member: MemberDto) {
    setFeedback(null);
    setMemberToRevoke(member);
  }

  function cancelRevokeMember() {
    if (revokingMember) return;
    setMemberToRevoke(null);
  }

  async function confirmRevokeMember() {
    if (!memberToRevoke) return;
    setRevokingMember(true);
    setFeedback(null);
    const result = await revokeSchoolMember(memberToRevoke.membershipId, csrfToken);
    setRevokingMember(false);

    if (!result.ok) {
      setMemberToRevoke(null);
      setFeedback({ tone: "error", ...result.problem, status: result.status });
      return;
    }

    const revokedId = memberToRevoke.membershipId;
    setMembers((current) =>
      current.map((item) =>
        item.membershipId === revokedId ? { ...item, status: "Revoked" } : item,
      ),
    );
    setMemberToRevoke(null);
    if (selectedMember?.membershipId === revokedId) {
      setSelectedMember(null);
    }
    setFeedback({ tone: "success", title: "Acceso retirado." });
    router.refresh();
  }

  async function handleResendInvitation(invitation: InstitutionStaffInvitationDto) {
    setFeedback(null);
    setBusyInvitationId(invitation.id);
    const result = await resendStaffInvitation(invitation.id, csrfToken);
    setBusyInvitationId(null);

    if (!result.ok) {
      setFeedback({ tone: "error", ...result.problem, status: result.status });
      return;
    }

    setFeedback({ tone: "success", title: "Se solicitó reenviar la invitación." });
    const refreshed = await fetchStaffInvitations();
    if (refreshed.ok) {
      setInvitations(refreshed.data);
    }
    router.refresh();
  }

  function requestRevokeInvitation(invitation: InstitutionStaffInvitationDto) {
    setFeedback(null);
    setInvitationToRevoke(invitation);
  }

  function cancelRevokeInvitation() {
    if (busyInvitationId) return;
    setInvitationToRevoke(null);
  }

  async function confirmRevokeInvitation() {
    if (!invitationToRevoke) return;
    setBusyInvitationId(invitationToRevoke.id);
    setFeedback(null);
    const result = await revokeStaffInvitation(invitationToRevoke.id, csrfToken);
    setBusyInvitationId(null);

    if (!result.ok) {
      setInvitationToRevoke(null);
      setFeedback({ tone: "error", ...result.problem, status: result.status });
      return;
    }

    const revokedId = invitationToRevoke.id;
    setInvitations((current) =>
      current.map((item) =>
        item.id === revokedId ? { ...item, revokedAtUtc: new Date().toISOString() } : item,
      ),
    );
    setInvitationToRevoke(null);
    setFeedback({ tone: "success", title: "Invitación revocada." });
    router.refresh();
  }

  return {
    members,
    filteredMembers,
    invitations,
    pendingInvitationsCount,
    roles,
    staffRoles,
    assignableRoles,
    problem,
    activeTab,
    setActiveTab,
    search,
    setSearch,
    roleFilterId,
    setRoleFilterId,
    refreshing,
    canManageMembers,
    refreshAll,
    // Invite panel
    inviteOpen,
    emailsInput,
    setEmailsInput,
    parsedEmails,
    inviteRoleIds,
    inviteError,
    inviteSubmitting,
    inviteResults,
    openInvitePanel,
    closeInvitePanel,
    toggleInviteRole,
    submitInvitations,
    // Member detail panel
    selectedMember,
    editRoleIds,
    rolesError,
    savingRoles,
    openMemberDetail,
    closeMemberDetail,
    toggleMemberRole,
    saveMemberRoles,
    // Confirm dialogs & invitation actions
    memberToRevoke,
    revokingMember,
    requestRevokeMember,
    cancelRevokeMember,
    confirmRevokeMember,
    invitationToRevoke,
    busyInvitationId,
    handleResendInvitation,
    requestRevokeInvitation,
    cancelRevokeInvitation,
    confirmRevokeInvitation,
  };
}

export type MembersWorkspaceState = ReturnType<typeof useMembersWorkspace>;
