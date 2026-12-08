import { Link } from "@inertiajs/react";
import { Button } from "@/components/ui/Button";

export function NotFoundPage() {
  return (
    <div className="relative z-1 flex min-h-[75vh] flex-col items-center justify-center overflow-hidden p-6 text-center">
      <img src="/images/error/404.svg" alt="404" className="mx-auto mb-6 max-w-sm dark:hidden" />
      <img src="/images/error/404-dark.svg" alt="404" className="mx-auto mb-6 hidden max-w-sm dark:block" />
      <h1 className="mb-2 text-2xl font-bold text-gray-800 dark:text-white/90">Page Not Found</h1>
      <p className="mb-6 max-w-md text-sm text-gray-500 dark:text-gray-400">
        The page you requested does not exist or has been moved.
      </p>
      <Link href="/">
        <Button variant="primary">Back to Dashboard</Button>
      </Link>
    </div>
  );
}
