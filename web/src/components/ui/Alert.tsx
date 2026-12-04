import type { ReactNode } from "react";

interface AlertProps {
  variant: "success" | "error" | "warning" | "info";
  title: string;
  message: ReactNode;
  className?: string;
}

const styles = {
  success: {
    box: "border-success-500 bg-success-50 dark:border-success-500/30 dark:bg-success-500/15",
    icon: "text-success-500",
  },
  error: {
    box: "border-error-500 bg-error-50 dark:border-error-500/30 dark:bg-error-500/15",
    icon: "text-error-500",
  },
  warning: {
    box: "border-warning-500 bg-warning-50 dark:border-warning-500/30 dark:bg-warning-500/15",
    icon: "text-warning-500",
  },
  info: {
    box: "border-blue-light-500 bg-blue-light-50 dark:border-blue-light-500/30 dark:bg-blue-light-500/15",
    icon: "text-blue-light-500",
  },
};

export function Alert({ variant, title, message, className = "" }: AlertProps) {
  const s = styles[variant];
  return (
    <div className={`rounded-xl border p-4 ${s.box} ${className}`}>
      <div className="flex items-start gap-3">
        <div className={`mt-0.5 shrink-0 ${s.icon}`}>
          <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            {variant === "success" && <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />}
            {variant === "error" && <path strokeLinecap="round" strokeLinejoin="round" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />}
            {variant === "warning" && <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />}
            {variant === "info" && <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />}
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="mb-1 text-sm font-semibold text-gray-800 dark:text-white/90">{title}</h4>
          <div className="text-sm text-gray-600 dark:text-gray-300">{message}</div>
        </div>
      </div>
    </div>
  );
}
