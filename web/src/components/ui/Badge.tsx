import type { ReactNode } from "react";
import type { BadgeColor } from "@/lib/format";

interface BadgeProps {
  variant?: "light" | "solid" | "ghost";
  color?: BadgeColor;
  size?: "sm" | "md";
  startIcon?: ReactNode;
  endIcon?: ReactNode;
  children: ReactNode;
  className?: string;
}

const lightMap: Record<BadgeColor, string> = {
  primary: "bg-brand-50 text-brand-500 dark:bg-brand-500/15 dark:text-brand-400",
  success: "bg-green-50 text-green-600 dark:bg-green-500/15 dark:text-green-400",
  error: "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400",
  warning: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
  info: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400",
  gray: "bg-gray-100 text-gray-700 dark:bg-white/5 dark:text-white/80",
};

const solidMap: Record<BadgeColor, string> = {
  primary: "bg-brand-500 text-white",
  success: "bg-green-500 text-white",
  error: "bg-red-500 text-white",
  warning: "bg-amber-500 text-white",
  info: "bg-sky-500 text-white",
  gray: "bg-gray-700 text-white dark:bg-white/10",
};

const ghostMap: Record<BadgeColor, string> = {
  primary: "border border-brand-500 text-brand-500 dark:text-brand-400",
  success: "border border-green-500 text-green-600 dark:text-green-400",
  error: "border border-red-500 text-red-600 dark:text-red-400",
  warning: "border border-amber-500 text-amber-600 dark:text-amber-400",
  info: "border border-sky-500 text-sky-600 dark:text-sky-400",
  gray: "border border-gray-300 text-gray-700 dark:border-gray-700 dark:text-gray-300",
};

export function Badge({
  variant = "light",
  color = "primary",
  size = "md",
  startIcon,
  endIcon,
  children,
  className = "",
}: BadgeProps) {
  const palette = variant === "solid" ? solidMap[color] : variant === "ghost" ? ghostMap[color] : lightMap[color];
  const sizing = size === "sm" ? "h-5.5 px-2 py-0.5 text-xs" : "h-6 px-2.5 py-0.5 text-xs";
  return (
    <span
      className={`inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-lg font-medium whitespace-nowrap select-none ${palette} ${sizing} ${className}`}
    >
      {startIcon}
      {children}
      {endIcon}
    </span>
  );
}
