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
  success: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500",
  error: "bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-500",
  warning: "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-orange-400",
  info: "bg-blue-light-50 text-blue-light-500 dark:bg-blue-light-500/15 dark:text-blue-light-500",
  gray: "bg-gray-100 text-gray-700 dark:bg-white/5 dark:text-white/80",
};

const solidMap: Record<BadgeColor, string> = {
  primary: "bg-brand-500 text-white",
  success: "bg-success-500 text-white",
  error: "bg-error-500 text-white",
  warning: "bg-warning-500 text-white",
  info: "bg-blue-light-500 text-white",
  gray: "bg-gray-700 text-white dark:bg-white/10",
};

const ghostMap: Record<BadgeColor, string> = {
  primary: "border border-brand-500 text-brand-500 dark:text-brand-400",
  success: "border border-success-500 text-success-600 dark:text-success-500",
  error: "border border-error-500 text-error-600 dark:text-error-500",
  warning: "border border-warning-500 text-warning-600 dark:text-orange-400",
  info: "border border-blue-light-500 text-blue-light-500",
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
  const sizing = size === "sm" ? "px-2 py-0.5 text-theme-xs" : "px-2.5 py-0.5 text-sm";
  return (
    <span
      className={`inline-flex items-center justify-center gap-1 rounded-full font-medium whitespace-nowrap ${palette} ${sizing} ${className}`}
    >
      {startIcon}
      {children}
      {endIcon}
    </span>
  );
}
