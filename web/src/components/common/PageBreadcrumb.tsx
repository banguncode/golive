import { Link } from "@inertiajs/react";
import { useI18n } from "@/context/I18nContext";

interface PageBreadcrumbProps {
  title: string;
  parentLabel?: string;
  parentTo?: string;
}

export function PageBreadcrumb({ title, parentLabel, parentTo = "/" }: PageBreadcrumbProps) {
  const { t } = useI18n();
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold text-gray-800 dark:text-white/90">{title}</h2>
      <nav aria-label="Breadcrumb">
        <ol className="flex items-center gap-1.5">
          <li>
            <Link
              href={parentTo}
              className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white"
            >
              {parentLabel || t("nav.dashboard")}
              <svg className="stroke-current" width="17" height="16" viewBox="0 0 17 16" fill="none">
                <path
                  d="M6.0765 12.667L10.2432 8.50033L6.0765 4.33366"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Link>
          </li>
          <li className="text-sm text-gray-800 dark:text-white/90">{title}</li>
        </ol>
      </nav>
    </div>
  );
}
