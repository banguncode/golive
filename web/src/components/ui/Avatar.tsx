interface AvatarProps {
  src?: string;
  alt: string;
  size?: "xsmall" | "small" | "medium" | "large" | "xlarge" | "xxlarge";
  status?: "online" | "offline" | "busy" | "none";
}

const sizeMap = {
  xsmall: "h-6 w-6",
  small: "h-8 w-8",
  medium: "h-10 w-10",
  large: "h-12 w-12",
  xlarge: "h-14 w-14",
  xxlarge: "h-16 w-16",
};

const dotSize = {
  xsmall: "h-1.5 w-1.5",
  small: "h-2 w-2",
  medium: "h-2.5 w-2.5",
  large: "h-3 w-3",
  xlarge: "h-3.5 w-3.5",
  xxlarge: "h-4 w-4",
};

const dotColor = {
  online: "bg-success-500",
  offline: "bg-error-400",
  busy: "bg-warning-500",
};

export function Avatar({ src, alt, size = "medium", status = "none" }: AvatarProps) {
  const imageSrc = src || "/images/user/owner.png";
  return (
    <div className={`relative rounded-full ${sizeMap[size]}`}>
      <img src={imageSrc} alt={alt} className="h-full w-full rounded-full object-cover" />
      {status !== "none" && (
        <span
          className={`absolute right-0 bottom-0 rounded-full border-[1.5px] border-white dark:border-gray-900 ${dotSize[size]} ${dotColor[status]}`}
        />
      )}
    </div>
  );
}
