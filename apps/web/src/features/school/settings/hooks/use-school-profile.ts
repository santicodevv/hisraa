"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  deleteInstitutionLogo,
  fetchInstitutionProfile,
  institutionLogoUrl,
  updateInstitutionProfile,
  uploadInstitutionLogo,
  type InstitutionLogoVariant,
} from "@/features/school/api/school-api";
import { useSchoolFeedback } from "@/features/school/hooks/use-school-feedback";
import {
  INSTITUTION_LOGO_UPDATED_EVENT,
  type InstitutionLogoUpdatedDetail,
} from "@/features/school/hooks/use-school-navigation";
import type { InstitutionProfileDto, ProblemDetails } from "@/lib/api/types";
import {
  institutionProfileSchema,
  toInstitutionProfileFormValues,
  toUpdateInstitutionProfileRequest,
  type InstitutionProfileFormValues,
} from "../schemas/settings-profile-schemas";
import { readImageSize, validateInstitutionLogoSize } from "../lib/institution-logo-rules";

const LOGO_LABELS: Record<InstitutionLogoVariant, string> = {
  full: "Logo grande",
  compact: "Logo del menú compacto",
};

interface UseSchoolProfileParams {
  initialProfile: InstitutionProfileDto;
  csrfToken: string;
}

export function useSchoolProfile({ initialProfile, csrfToken }: UseSchoolProfileParams) {
  const router = useRouter();
  const [profile, setProfile] = useState<InstitutionProfileDto>(initialProfile);
  const [values, setValues] = useState<InstitutionProfileFormValues>(() =>
    toInstitutionProfileFormValues(initialProfile),
  );
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof InstitutionProfileFormValues, string>>
  >({});
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState<InstitutionLogoVariant | null>(null);
  const [logoVersions, setLogoVersions] = useState<Record<InstitutionLogoVariant, number>>({
    full: initialProfile.version,
    compact: initialProfile.version,
  });
  const [reloading, setReloading] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [feedback, setFeedback] = useState<Parameters<typeof useSchoolFeedback>[0]>(null);
  useSchoolFeedback(feedback);

  const isDirty =
    values.name.trim() !== profile.name ||
    values.contactEmail.trim() !== (profile.contactEmail ?? "") ||
    values.phone.trim() !== (profile.phone ?? "") ||
    values.address.trim() !== (profile.address ?? "");

  function updateField<K extends keyof InstitutionProfileFormValues>(
    field: K,
    value: InstitutionProfileFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
    }
  }

  function resetForm() {
    setValues(toInstitutionProfileFormValues(profile));
    setFieldErrors({});
    setProblem(null);
  }

  async function reloadProfile() {
    setReloading(true);
    const result = await fetchInstitutionProfile();
    setReloading(false);
    if (result.ok) {
      setProfile(result.data);
      setValues(toInstitutionProfileFormValues(result.data));
      setFieldErrors({});
      router.refresh();
    } else {
      setProblem(result.problem);
    }
  }

  async function handleSubmit() {
    setFeedback(null);
    setProblem(null);
    setFieldErrors({});

    const parsed = institutionProfileSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof InstitutionProfileFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof InstitutionProfileFormValues | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSaving(true);
    const payload = toUpdateInstitutionProfileRequest(parsed.data, profile.version);
    const result = await updateInstitutionProfile(payload, csrfToken);
    setSaving(false);

    if (!result.ok) {
      if (result.status === 409) {
        setFeedback({
          tone: "error",
          title: "Los datos del colegio cambiaron en otra sesión.",
          detail: "Se recargó la información más reciente. Revisa los campos y vuelve a guardar.",
          status: 409,
        });
        await reloadProfile();
        return;
      }
      setFeedback({ tone: "error", ...result.problem, status: result.status });
      return;
    }

    setProfile(result.data);
    setValues(toInstitutionProfileFormValues(result.data));
    setFeedback({ tone: "success", title: "Datos del colegio actualizados." });
    router.refresh();
  }

  function announceLogo(variant: InstitutionLogoVariant, hasLogo: boolean) {
    const nextVersion = Date.now();
    setLogoVersions((current) => ({ ...current, [variant]: nextVersion }));
    window.dispatchEvent(
      new CustomEvent<InstitutionLogoUpdatedDetail>(INSTITUTION_LOGO_UPDATED_EVENT, {
        detail: { hasLogo, version: nextVersion, variant },
      }),
    );
  }

  async function handleUploadLogo(variant: InstitutionLogoVariant, file: File | null) {
    if (!file || logoBusy) return;
    setFeedback(null);
    setProblem(null);

    // Se revisan las medidas antes de subir; el backend vuelve a validarlas.
    let sizeError: string | null;
    try {
      const { width, height } = await readImageSize(file);
      sizeError = validateInstitutionLogoSize(variant, width, height);
    } catch {
      sizeError = "No se pudo leer la imagen. Usa un archivo PNG o JPG.";
    }
    if (sizeError) {
      setFeedback({
        tone: "error",
        title: `${LOGO_LABELS[variant]}: imagen no válida`,
        detail: sizeError,
      });
      return;
    }

    setLogoBusy(variant);
    const result = await uploadInstitutionLogo(file, csrfToken, variant);
    setLogoBusy(null);

    if (!result.ok) {
      setProblem(result.problem);
      setFeedback({ tone: "error", ...result.problem, status: result.status });
      return;
    }

    setProfile(result.data);
    announceLogo(variant, true);
    setFeedback({ tone: "success", title: `${LOGO_LABELS[variant]} actualizado.` });
    router.refresh();
  }

  async function handleDeleteLogo(variant: InstitutionLogoVariant) {
    const current = variant === "compact" ? profile.compactLogoUrl : profile.logoUrl;
    if (logoBusy || !current) return;
    setFeedback(null);
    setProblem(null);
    setLogoBusy(variant);
    const result = await deleteInstitutionLogo(csrfToken, variant);
    setLogoBusy(null);

    if (!result.ok) {
      setProblem(result.problem);
      setFeedback({ tone: "error", ...result.problem, status: result.status });
      return;
    }

    setProfile(result.data);
    announceLogo(variant, false);
    setFeedback({ tone: "success", title: `${LOGO_LABELS[variant]} eliminado.` });
    router.refresh();
  }

  return {
    profile,
    values,
    fieldErrors,
    isDirty,
    saving,
    logoBusy,
    logoPreviewUrls: {
      full: profile.logoUrl ? institutionLogoUrl(logoVersions.full, "full") : null,
      compact: profile.compactLogoUrl ? institutionLogoUrl(logoVersions.compact, "compact") : null,
    } satisfies Record<InstitutionLogoVariant, string | null>,
    reloading,
    problem,
    updateField,
    resetForm,
    handleSubmit,
    handleUploadLogo,
    handleDeleteLogo,
  };
}
