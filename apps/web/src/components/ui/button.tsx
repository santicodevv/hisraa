import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const tones = {
  default:
    "border-transparent bg-blue-600 text-white shadow-sm shadow-blue-600/15 hover:bg-blue-700 active:bg-blue-800",
  outline:
    "border-control bg-white text-slate-700 shadow-xs hover:border-blue-600 hover:bg-blue-50 hover:text-blue-700",
  secondary: "border-transparent bg-blue-50 text-blue-700 hover:bg-blue-100",
  ghost: "border-transparent bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-950",
  destructive: "border-transparent bg-red-600 text-white hover:bg-red-700",
  link: "border-transparent bg-transparent text-blue-600 underline-offset-4 hover:underline",
};
const sizes = {
  default: "min-h-9 px-3.5 py-2 text-xs",
  sm: "min-h-[30px] px-2.5 py-1.5 text-[11px]",
  lg: "min-h-[42px] px-[18px] py-2.5 text-xs",
  icon: "size-9 shrink-0 p-2",
};
const schoolTones = {
  default:
    "school:border-transparent school:bg-[#2563EB] school:text-white school:shadow-xs school:shadow-blue-600/15 school:hover:bg-[#1D4ED8] school:active:bg-[#1E40AF]",
  outline:
    "school:border-[#E2E8F0] school:bg-white school:text-[#0F172A] school:shadow-none school:hover:border-[#93C5FD] school:hover:bg-[#EFF6FF] school:hover:text-[#2563EB]",
  secondary:
    "school:border-transparent school:bg-[#F1F5F9] school:text-[#0F172A] school:hover:bg-[#EFF6FF] school:hover:text-[#2563EB]",
  ghost:
    "school:border-transparent school:text-[#52617A] school:hover:bg-[#EFF6FF] school:hover:text-[#2563EB]",
  destructive:
    "school:border-transparent school:bg-red-600 school:text-white school:hover:bg-red-700 school:active:bg-red-800",
  link: "school:text-[#2563EB] school:hover:text-[#1D4ED8]",
};
const schoolSizes = {
  default: "school:min-h-10 school:px-4 school:py-2",
  sm: "school:min-h-9 school:px-3 school:py-1.5 school:text-school-small",
  lg: "school:min-h-11 school:px-5 school:py-2.5",
  icon: "school:size-9 school:min-h-9 school:p-2",
};
type Appearance = { variant?: keyof typeof tones; size?: keyof typeof sizes; className?: string };
export function buttonStyles({
  variant = "default",
  size = "default",
  className,
}: Appearance = {}) {
  return cn(
    "ui-button",
    "inline-flex items-center justify-center gap-2 rounded-[9px] border font-semibold leading-5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 disabled:shadow-none [&_svg]:size-4 [&_svg]:shrink-0",
    tones[variant],
    sizes[size],
    "school:rounded-[10px] school:border school:text-school-button school:transition-colors school:duration-150 school:focus-visible:outline-[#38BDF8] school:disabled:border-[#E2E8F0] school:disabled:bg-[#F1F5F9] school:disabled:text-[#94A3B8] school:disabled:opacity-100 school:[&_svg]:size-4",
    schoolTones[variant],
    schoolSizes[size],
    className,
  );
}
export type ButtonProps = ComponentProps<"button"> & Appearance;
export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonStyles({ variant, size, className })} {...props} />;
}
export function ButtonLink({
  variant,
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & Appearance) {
  return <Link className={buttonStyles({ variant, size, className })} {...props} />;
}
