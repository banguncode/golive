import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { Alert } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { BadgeColor } from "@/lib/format";

export function AlertsPage() {
  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Alerts" />
      <ComponentCard title="Default Alert">
        <div className="space-y-4">
          <Alert
            variant="default"
            title="Default Message"
            message="Be cautious when performing this action."
            linkHref="/"
          />
          <Alert variant="default" title="Default Message" message="Be cautious when performing this action." />
        </div>
      </ComponentCard>
      <ComponentCard title="Success Alert">
        <div className="space-y-4">
          <Alert
            variant="success"
            title="Success Message"
            message="Relay connected and streaming at target bitrate."
            linkHref="/"
          />
          <Alert variant="success" title="Success Message" message="Relay connected and streaming at target bitrate." />
        </div>
      </ComponentCard>
      <ComponentCard title="Warning Alert">
        <div className="space-y-4">
          <Alert
            variant="warning"
            title="Warning Message"
            message="Source frame rate dropped below target threshold."
            linkHref="/"
          />
          <Alert variant="warning" title="Warning Message" message="Source frame rate dropped below target threshold." />
        </div>
      </ComponentCard>
      <ComponentCard title="Error Alert">
        <div className="space-y-4">
          <Alert
            variant="error"
            title="Error Message"
            message="Upstream RTMP server closed the connection."
            linkHref="/"
          />
          <Alert variant="error" title="Error Message" message="Upstream RTMP server closed the connection." />
        </div>
      </ComponentCard>
      <ComponentCard title="Info Alert">
        <div className="space-y-4">
          <Alert
            variant="info"
            title="Info Message"
            message="Local HLS loopback segments are automatically purged on stop."
            linkHref="/"
          />
          <Alert
            variant="info"
            title="Info Message"
            message="Local HLS loopback segments are automatically purged on stop."
          />
        </div>
      </ComponentCard>
    </div>
  );
}

export function AvatarsPage() {
  const sizes = ["xsmall", "small", "medium", "large", "xlarge", "xxlarge"] as const;
  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Avatars" />
      <ComponentCard title="Default Avatars">
        <div className="flex flex-wrap items-center gap-4">
          {sizes.map((s) => (
            <Avatar key={s} src="/images/user/user-01.jpg" alt="User" size={s} />
          ))}
        </div>
      </ComponentCard>
      <ComponentCard title="Avatars with Status Indicator">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar src="/images/user/user-01.jpg" alt="Online" size="large" status="online" />
          <Avatar src="/images/user/user-02.jpg" alt="Offline" size="large" status="offline" />
          <Avatar src="/images/user/user-03.jpg" alt="Busy" size="large" status="busy" />
        </div>
      </ComponentCard>
    </div>
  );
}

export function BadgesPage() {
  const colors: BadgeColor[] = ["primary", "success", "error", "warning", "info", "gray"];
  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Badges" />
      <ComponentCard title="Light Background">
        <div className="flex flex-wrap gap-3">
          {colors.map((c) => (
            <Badge key={c} variant="light" color={c}>{c}</Badge>
          ))}
        </div>
      </ComponentCard>
      <ComponentCard title="Solid Background">
        <div className="flex flex-wrap gap-3">
          {colors.map((c) => (
            <Badge key={c} variant="solid" color={c}>{c}</Badge>
          ))}
        </div>
      </ComponentCard>
      <ComponentCard title="Ghost Variant">
        <div className="flex flex-wrap gap-3">
          {colors.map((c) => (
            <Badge key={c} variant="ghost" color={c}>{c}</Badge>
          ))}
        </div>
      </ComponentCard>
    </div>
  );
}

export function ButtonsPage() {
  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Buttons" />
      <ComponentCard title="Button Variants">
        <div className="flex flex-wrap items-center gap-4">
          <Button variant="primary" size="sm">Primary SM</Button>
          <Button variant="primary" size="md">Primary MD</Button>
          <Button variant="outline" size="md">Outline</Button>
          <Button variant="danger" size="md">Danger</Button>
          <Button variant="ghost" size="md">Ghost</Button>
        </div>
      </ComponentCard>
    </div>
  );
}

export function ImagesPage() {
  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Images" />
      <ComponentCard title="Responsive Image">
        <img
          src="/images/grid-image/image-01.png"
          alt="Responsive cover"
          className="w-full rounded-xl border border-gray-200 dark:border-gray-800"
        />
      </ComponentCard>
      <ComponentCard title="Image Grid">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <img src="/images/grid-image/image-02.png" alt="Grid 1" className="w-full rounded-xl" />
          <img src="/images/grid-image/image-03.png" alt="Grid 2" className="w-full rounded-xl" />
          <img src="/images/grid-image/image-04.png" alt="Grid 3" className="w-full rounded-xl" />
        </div>
      </ComponentCard>
    </div>
  );
}

export function VideosPage() {
  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Videos" />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ComponentCard title="Aspect Ratio 16:9">
          <div className="flex aspect-video items-center justify-center rounded-xl bg-gray-900 text-sm text-gray-300">
            16:9 Video Frame Container
          </div>
        </ComponentCard>
        <ComponentCard title="Aspect Ratio 4:3">
          <div className="flex aspect-4/3 items-center justify-center rounded-xl bg-gray-900 text-sm text-gray-300">
            4:3 Video Frame Container
          </div>
        </ComponentCard>
      </div>
    </div>
  );
}
