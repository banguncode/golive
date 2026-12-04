import type { ReactNode } from "react";

interface ComponentCardProps {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function ComponentCard({ title, description, action, children, className = "" }: ComponentCardProps) {
  return (
    <div
      className={`rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03] ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5">
        <div>
          <h3 className="text-base font-medium text-gray-800 dark:text-white/90">{title}</h3>
          {description && <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{description}</p>}
        </div>
        {action}
      </div>
      <div className="border-t border-gray-100 p-4 sm:p-6 dark:border-gray-800">{children}</div>
    </div>
  );
}
