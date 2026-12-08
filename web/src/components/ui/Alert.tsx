import type { ReactNode } from "react";
import { Link } from "@inertiajs/react";

export type AlertVariant = "default" | "success" | "error" | "warning" | "info";

interface AlertProps {
  variant?: AlertVariant;
  title: string;
  message: ReactNode;
  linkHref?: string;
  linkText?: string;
  className?: string;
}

const styles: Record<AlertVariant, { box: string; icon: string }> = {
  default: {
    box: "border-gray-200 bg-white dark:border-gray-800 dark:bg-[#1E2634]",
    icon: "text-gray-500 dark:text-gray-400",
  },
  success: {
    box: "border-green-500 bg-green-50 dark:border-green-500/30 dark:bg-green-500/10",
    icon: "text-green-500 dark:text-green-400",
  },
  error: {
    box: "border-red-500 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10",
    icon: "text-red-500 dark:text-red-400",
  },
  warning: {
    box: "border-amber-500 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10",
    icon: "text-amber-500 dark:text-amber-400",
  },
  info: {
    box: "border-sky-500 bg-sky-50 dark:border-sky-500/30 dark:bg-sky-500/10",
    icon: "text-sky-500 dark:text-sky-400",
  },
};

function AlertIcon({ variant }: { variant: AlertVariant }) {
  switch (variant) {
    case "success":
      return (
        <svg
          className="size-5"
          xmlns="http://www.w3.org/2000/svg"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="M16 9l-5.5 5.5L8 12" />
        </svg>
      );
    case "error":
      return (
        <svg
          className="size-5"
          xmlns="http://www.w3.org/2000/svg"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 16h.01M12 8v4M15.312 2a2 2 0 011.414.586l4.688 4.688A2 2 0 0122 8.688v6.624a2 2 0 01-.586 1.414l-4.688 4.688a2 2 0 01-1.414.586H8.688a2 2 0 01-1.414-.586l-4.688-4.688A2 2 0 012 15.312V8.688a2 2 0 01.586-1.414l4.688-4.688A2 2 0 018.688 2z" />
        </svg>
      );
    case "warning":
      return (
        <svg
          className="size-5"
          xmlns="http://www.w3.org/2000/svg"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21.73 18l-8-14a2 2 0 00-3.48 0l-8 14A2 2 0 004 21h16a2 2 0 001.73-3M12 9v4M12 17h.01" />
        </svg>
      );
    case "info":
    case "default":
    default:
      return (
        <svg
          className="size-5"
          xmlns="http://www.w3.org/2000/svg"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4M12 8h.01" />
        </svg>
      );
  }
}

export function Alert({
  variant = "default",
  title,
  message,
  linkHref,
  linkText = "Learn more",
  className = "",
}: AlertProps) {
  const s = styles[variant];
  return (
    <div
      role="alert"
      className={`rounded-xl border p-4 text-start text-sm text-gray-700 dark:text-gray-300 ${s.box} ${className}`}
    >
      <div className="flex items-start gap-3">
        <div className={`mt-0.5 shrink-0 ${s.icon}`}>
          <AlertIcon variant={variant} />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-base font-medium text-gray-800 dark:text-white/90">{title}</h4>
          <div className="mt-1 text-sm text-gray-500 dark:text-gray-400">{message}</div>
          {linkHref && (
            <Link
              href={linkHref}
              className="mt-3 inline-block text-sm font-medium text-gray-500 underline dark:text-gray-400"
            >
              {linkText}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
