import type { IconProps } from "./icons";

/**
 * Extra icons used by the v0.2 three-column shell. They share the stroke
 * conventions of `icons.tsx` and stay local to the layout so the shared icon
 * set can keep its original, smaller surface area.
 */
type IconBaseProps = IconProps & {
  children: React.ReactNode;
};

function LayoutIconBase({ size = 18, className, children }: IconBaseProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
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

/** Panel-left glyph: shows/hides the sidebar. */
export function SidebarIcon(props: IconProps) {
  return (
    <LayoutIconBase {...props}>
      <rect x="3.2" y="4.4" width="17.6" height="15.2" rx="2.6" />
      <path d="M9.3 4.8v14.4" />
    </LayoutIconBase>
  );
}

/** Two equal panes: Markdown source + live preview side by side. */
export function SplitIcon(props: IconProps) {
  return (
    <LayoutIconBase {...props}>
      <rect x="3.2" y="4.4" width="17.6" height="15.2" rx="2.6" />
      <path d="M12 4.8v14.4" />
    </LayoutIconBase>
  );
}

/** Rendered preview only. */
export function EyeIcon(props: IconProps) {
  return (
    <LayoutIconBase {...props}>
      <path d="M2.8 12S6.3 5.9 12 5.9 21.2 12 21.2 12 17.7 18.1 12 18.1 2.8 12 2.8 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </LayoutIconBase>
  );
}

/** Hash glyph used for tag section headings. */
export function HashIcon(props: IconProps) {
  return (
    <LayoutIconBase {...props}>
      <path d="M9.4 4.6 7.8 19.4M16.2 4.6l-1.6 14.8M4.6 9h15M4 15h15" />
    </LayoutIconBase>
  );
}

/** Tag glyph shown at the start of the tag editor. */
export function TagIcon(props: IconProps) {
  return (
    <LayoutIconBase {...props}>
      <path d="M3.6 11.6V4.4a.8.8 0 0 1 .8-.8h7.2l8.8 8.8-8 8-8.8-8.8Z" />
      <circle cx="7.9" cy="8.1" r="1.3" />
    </LayoutIconBase>
  );
}
