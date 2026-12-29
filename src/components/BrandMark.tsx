import { useId } from "react";

type BrandMarkProps = {
  size?: number;
  className?: string;
};

/**
 * Decorative Quick Note mark: a cream note sheet with a terracotta bolt badge
 * on a teal rounded tile. Drawn inline so no image or font is required.
 */
export function BrandMark({ size = 38, className }: BrandMarkProps) {
  const gradientId = `qn-brand-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="8"
          y1="4"
          x2="56"
          y2="62"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#3d8d85" />
          <stop offset="1" stopColor="#1d5150" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="17" fill={`url(#${gradientId})`} />
      <g transform="rotate(-5 32 32)">
        <rect x="15.5" y="10.5" width="31" height="42" rx="5.5" fill="#fbf3e2" />
        <path
          d="M38.5 10.5h3.5a5 5 0 0 1 5 5v5.5h-5.5a3 3 0 0 1-3-3v-7.5Z"
          fill="#e6d5b6"
        />
        <rect x="21.5" y="21.5" width="19" height="3.6" rx="1.8" fill="#2f6f71" />
        <rect x="21.5" y="28.5" width="15" height="3.2" rx="1.6" fill="#86b4ac" />
        <rect x="21.5" y="35" width="18" height="3.2" rx="1.6" fill="#86b4ac" />
        <rect x="21.5" y="41.5" width="10" height="3.2" rx="1.6" fill="#c0694a" />
      </g>
      <circle cx="46" cy="45" r="12.5" fill="#fbf3e2" />
      <circle cx="46" cy="45" r="10" fill="#b85c3c" />
      <path
        d="M48.4 38.3 41.2 46.7h4.3l-1.4 6.4 7.2-8.6h-4.4l1.5-6.2Z"
        fill="#fff7ea"
      />
    </svg>
  );
}
