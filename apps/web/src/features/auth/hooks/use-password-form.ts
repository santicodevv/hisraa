"use client";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { submitPassword } from "../api/password-api";
import {
  forgotPasswordSchema,
  changePasswordSchema,
  resetPasswordSchema,
  type PasswordAction,
  type PasswordFormValues,
} from "../schemas/password-schemas";
import type { ProblemDetails } from "@/lib/api/types";

export function usePasswordForm(action: PasswordAction, csrfToken?: string) {
  const [done, setDone] = useState(false);
  const [token, setToken] = useState("");
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const validLink = /^[a-fA-F0-9]{32}\.[a-fA-F0-9]{64}$/.test(token);
  const form = useForm<PasswordFormValues>({
    defaultValues: { email: "", currentPassword: "", newPassword: "", confirmPassword: "" },
  });
  useEffect(() => {
    if (action !== "reset") return;
    const value = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (value) {
      window.history.replaceState(null, "", window.location.pathname);
      // El fragmento solo existe en el navegador; retirarlo antes de actualizar el formulario.
      queueMicrotask(() => setToken(value));
    }
  }, [action]);
  const submit = form.handleSubmit(async (values) => {
    setProblem(null);
    const payload =
      action === "forgot"
        ? { email: values.email }
        : action === "reset"
          ? { token, newPassword: values.newPassword }
          : { currentPassword: values.currentPassword, newPassword: values.newPassword };
    const schema =
      action === "forgot"
        ? forgotPasswordSchema
        : action === "reset"
          ? resetPasswordSchema
          : changePasswordSchema;
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "email" || key === "currentPassword" || key === "newPassword")
          form.setError(key, { message: issue.message }, { shouldFocus: true });
        else setProblem({ title: issue.message, status: 400 });
      }
      return;
    }
    if (action !== "forgot" && values.confirmPassword !== values.newPassword) {
      form.setError(
        "confirmPassword",
        { message: "Las contraseñas no coinciden." },
        { shouldFocus: true },
      );
      return;
    }
    const error = await submitPassword(action, parsed.data, csrfToken);
    if (error) {
      setProblem(error);
      return;
    }
    setToken("");
    form.reset();
    setDone(true);
  });
  return { form, done, validLink, problem, submit };
}
