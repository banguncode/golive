import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";

export function BlankPage() {
  return (
    <div>
      <PageBreadcrumb title="Blank Page" />
      <div className="min-h-[60vh] rounded-2xl border border-gray-200 bg-white px-5 py-7 xl:px-10 xl:py-12 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="mx-auto w-full max-w-[630px] text-center">
          <h3 className="mb-4 text-theme-xl font-semibold text-gray-800 sm:text-2xl dark:text-white/90">
            Blank Starter Page
          </h3>
          <p className="text-sm text-gray-500 sm:text-base dark:text-gray-400">
            Use this layout container to build additional operational panels on the TailAdmin grid.
          </p>
        </div>
      </div>
    </div>
  );
}
