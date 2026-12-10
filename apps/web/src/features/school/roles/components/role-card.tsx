"use client";

import { Copy, ShieldCheck, Trash2, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { PermissionDefinitionDto, RoleDto } from "@/lib/api/types";
import {
  countVisiblePermissions,
  formatPeopleCount,
  formatPermissionsCount,
} from "../schemas/role-permissions";
import styles from "./roles.module.css";

interface RoleCardProps {
  role: RoleDto;
  catalog: readonly PermissionDefinitionDto[];
  onOpen: (role: RoleDto) => void;
  onDuplicate: (role: RoleDto) => void;
  onDelete: (role: RoleDto) => void;
}

export function RoleCard({ role, catalog, onOpen, onDuplicate, onDelete }: RoleCardProps) {
  const visiblePermissionsCount = countVisiblePermissions(role.permissions, catalog);

  return (
    <article className={styles.card}>
      <div className={styles.cardTop}>
        <div className={styles.cardTitleRow}>
          <button type="button" className={styles.cardTitleButton} onClick={() => onOpen(role)}>
            {role.name}
          </button>
          <Badge variant={role.isSystem ? "secondary" : "outline"}>
            {role.isSystem ? "Predefinido" : "Personalizado"}
          </Badge>
        </div>

        <p className={styles.cardDescription}>
          {role.description?.trim() || "Sin descripción definida para este rol."}
        </p>

        <div className={styles.cardMeta}>
          <span className={styles.cardMetaItem}>
            <Users className="size-4" aria-hidden="true" />
            {formatPeopleCount(role.memberCount ?? 0)}
          </span>
          <span className={styles.cardMetaItem}>
            <ShieldCheck className="size-4" aria-hidden="true" />
            {formatPermissionsCount(visiblePermissionsCount)}
          </span>
        </div>
      </div>

      <div className={styles.cardFooter}>
        <Button variant="outline" size="sm" onClick={() => onOpen(role)}>
          Configurar
        </Button>
        <div className={styles.cardFooterActions}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDuplicate(role)}
            aria-label={`Duplicar rol ${role.name}`}
          >
            <Copy className="size-4" aria-hidden="true" />
            Duplicar
          </Button>
          {!role.isSystem && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDelete(role)}
              aria-label={`Eliminar rol ${role.name}`}
              className="school:text-school-error school:hover:bg-school-error-bg school:hover:text-school-error"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
