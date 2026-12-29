export type IconProps = {
  size?: number;
  className?: string;
};

type IconBaseProps = IconProps & {
  children: React.ReactNode;
  filled?: boolean;
  viewBox?: string;
};

function IconBase({
  size = 18,
  className,
  children,
  filled = false,
  viewBox = "0 0 24 24",
}: IconBaseProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox={viewBox}
      fill={filled ? "currentColor" : "none"}
      stroke={filled ? "none" : "currentColor"}
      strokeWidth={filled ? undefined : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {children}
    </svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.6 4.6" />
    </IconBase>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 5v14M5 12h14" />
    </IconBase>
  );
}

export function BoltIcon(props: IconProps) {
  return (
    <IconBase {...props} filled>
      <path d="M13.6 2.2 4.8 13.4h5.3L8.9 21.8 19.2 9.9h-5.4l-.2-7.7Z" />
    </IconBase>
  );
}

export function SlidersIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 7h8.5M17.5 7H20M4 17h2.5M11.5 17H20" />
      <circle cx="15" cy="7" r="2.4" />
      <circle cx="9" cy="17" r="2.4" />
    </IconBase>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m6 6 12 12M18 6 6 18" />
    </IconBase>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 7h16M9.2 7V4.8h5.6V7M6.6 7l.8 12.2h9.2L17.4 7M10 11v4.6M14 11v4.6" />
    </IconBase>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m5 12.6 4.2 4.1L19 6.6" />
    </IconBase>
  );
}

export function AlertIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 3.6 21.4 20H2.6L12 3.6Z" />
      <path d="M12 9.6v4.6" />
      <circle cx="12" cy="16.9" r=".7" fill="currentColor" stroke="none" />
    </IconBase>
  );
}

export function InfoIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 11v5.2" />
      <circle cx="12" cy="7.9" r=".7" fill="currentColor" stroke="none" />
    </IconBase>
  );
}

export function EditIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4.2 19.8h4L18.7 9.3l-4-4L4.2 15.8v4Z" />
      <path d="m13.4 6.6 4 4" />
    </IconBase>
  );
}

export function NoteIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M6.4 3.4h8l4.2 4.2v13H6.4v-17.2Z" />
      <path d="M14.4 3.4v4.2h4.2M9.4 12h6M9.4 16h4" />
    </IconBase>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m6 9.2 6 6 6-6" />
    </IconBase>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 7.6V12l3 1.9" />
    </IconBase>
  );
}

/** Small text-free arrow used by the "Open Settings" affordance. */
export function ArrowRightIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </IconBase>
  );
}

export type IconComponent = (props: IconProps) => React.ReactElement;
