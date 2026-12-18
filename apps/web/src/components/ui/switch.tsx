import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Switch({ className, ...props }: Omit<ComponentProps<"input">, "type" | "role">) {
  return (
    <input
      {...props}
      type="checkbox"
      role="switch"
      data-ui="switch"
      className={cn(
        "ui-switch h-6.5 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-[#cbd5e1] checked:bg-[#2563eb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8] disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
    />
  );
}
