import type { SVGProps } from "react";

export type IconName =
  | "workspace"
  | "history"
  | "companies"
  | "settings"
  | "sun"
  | "moon"
  | "monitor"
  | "globe"
  | "upload"
  | "folder"
  | "filePdf"
  | "fileImage"
  | "fileDoc"
  | "fileSheet"
  | "file"
  | "x"
  | "check"
  | "checkCircle"
  | "alert"
  | "alertCircle"
  | "edit"
  | "eye"
  | "eyeOff"
  | "sparkles"
  | "arrowRight"
  | "undo"
  | "plus"
  | "search"
  | "chevronDown"
  | "chevronRight"
  | "chevronLeft"
  | "shield"
  | "info"
  | "refresh"
  | "download"
  | "copy"
  | "external"
  | "panel"
  | "merge"
  | "tag"
  | "clock"
  | "cloud"
  | "cpu"
  | "key"
  | "trash"
  | "reset"
  | "folderOpen"
  | "lock"
  | "languages"
  | "sliders"
  | "list";

const paths: Record<IconName, React.ReactNode> = {
  workspace: (
    <>
      <path d="M4 7.5V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-6.2a2 2 0 0 1-1.6-.8L9.2 4.8A2 2 0 0 0 7.6 4H6a2 2 0 0 0-2 2v1.5Z" />
      <path d="M8 13h8M8 17h5" />
    </>
  ),
  history: (
    <>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.3" />
      <path d="M3.5 4.5v3.8h3.8" />
      <path d="M12 8v4.4l3 1.8" />
    </>
  ),
  companies: (
    <>
      <path d="M4 21V6.5A1.5 1.5 0 0 1 5.5 5h7A1.5 1.5 0 0 1 14 6.5V21" />
      <path d="M14 10h4.5A1.5 1.5 0 0 1 20 11.5V21" />
      <path d="M2.5 21h19M7.5 9h3M7.5 13h3M7.5 17h3M17 14h.01M17 17.5h.01" />
    </>
  ),
  settings: (
    <>
      <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h7M15 18h5" />
      <circle cx="15" cy="6" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="13" cy="18" r="2" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />,
  monitor: (
    <>
      <rect x="3" y="4.5" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16.5V20" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </>
  ),
  upload: (
    <>
      <path d="M12 16V4M7.5 8.5 12 4l4.5 4.5" />
      <path d="M4 16.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.5" />
    </>
  ),
  folder: (
    <path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h4l2 2.2h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7.5Z" />
  ),
  folderOpen: (
    <>
      <path d="M3.5 8V6.5a2 2 0 0 1 2-2h4l2 2.2h6a2 2 0 0 1 2 2V10" />
      <path d="M4.2 10h16.3a1 1 0 0 1 .95 1.3l-2 6.9a2 2 0 0 1-1.92 1.3H5.5a2 2 0 0 1-2-2v-6.5a1 1 0 0 1 .7-1Z" />
    </>
  ),
  filePdf: (
    <>
      <path d="M6 2.5h8l4.5 4.5v13A1.5 1.5 0 0 1 17 21.5H6A1.5 1.5 0 0 1 4.5 20V4A1.5 1.5 0 0 1 6 2.5Z" />
      <path d="M14 2.5V7h4.5M8 15.5v-3h1.4a1 1 0 0 1 0 2H8M12.2 15.5v-3h1a1.5 1.5 0 0 1 0 3h-1ZM16.6 15.5v-3h1.8M16.6 14h1.4" />
    </>
  ),
  fileImage: (
    <>
      <path d="M6 2.5h8l4.5 4.5v13A1.5 1.5 0 0 1 17 21.5H6A1.5 1.5 0 0 1 4.5 20V4A1.5 1.5 0 0 1 6 2.5Z" />
      <path d="M14 2.5V7h4.5M8 17l2.5-2.8 2 2 1.5-1.6 2 2.4" />
      <circle cx="9.2" cy="12.6" r="1" />
    </>
  ),
  fileDoc: (
    <>
      <path d="M6 2.5h8l4.5 4.5v13A1.5 1.5 0 0 1 17 21.5H6A1.5 1.5 0 0 1 4.5 20V4A1.5 1.5 0 0 1 6 2.5Z" />
      <path d="M14 2.5V7h4.5M8 12h8M8 15.5h8M8 19h5" />
    </>
  ),
  fileSheet: (
    <>
      <path d="M6 2.5h8l4.5 4.5v13A1.5 1.5 0 0 1 17 21.5H6A1.5 1.5 0 0 1 4.5 20V4A1.5 1.5 0 0 1 6 2.5Z" />
      <path d="M14 2.5V7h4.5M8 11.5h8v7H8zM8 15h8M12 11.5v7" />
    </>
  ),
  file: (
    <>
      <path d="M6 2.5h8l4.5 4.5v13A1.5 1.5 0 0 1 17 21.5H6A1.5 1.5 0 0 1 4.5 20V4A1.5 1.5 0 0 1 6 2.5Z" />
      <path d="M14 2.5V7h4.5" />
    </>
  ),
  x: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="m5 12.5 4.5 4.5L19 7" />,
  checkCircle: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12.3 2.8 2.8L16 9.5" />
    </>
  ),
  alert: <path d="M12 3.5 2.8 19.5h18.4L12 3.5ZM12 10v4.2M12 17.2h.01" />,
  alertCircle: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5V13M12 16.4h.01" />
    </>
  ),
  edit: (
    <>
      <path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
      <path d="m13.5 6.5 3 3" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M3 3l18 18" />
      <path d="M10.6 5.9A9.8 9.8 0 0 1 12 5.8c6 0 9.5 6.2 9.5 6.2a17.4 17.4 0 0 1-3 3.8M6.4 6.9A17 17 0 0 0 2.5 12S6 18.2 12 18.2c1.3 0 2.5-.3 3.6-.7" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
  sparkles: (
    <>
      <path d="M11 3.5 12.8 8 17 9.8l-4.2 1.9L11 16.2l-1.8-4.5L5 9.8l4.2-1.8L11 3.5Z" />
      <path d="m18 14 .9 2.1L21 17l-2.1.9L18 20l-.9-2.1L15 17l2.1-.9L18 14ZM5.5 16l.6 1.4 1.4.6-1.4.6L5.5 20l-.6-1.4L3.5 18l1.4-.6.6-1.4Z" />
    </>
  ),
  arrowRight: <path d="M4 12h16M14 6l6 6-6 6" />,
  undo: (
    <>
      <path d="M8.5 5 4 9.5 8.5 14" />
      <path d="M4 9.5h10a5.5 5.5 0 0 1 0 11H9" />
    </>
  ),
  reset: (
    <>
      <path d="M4.5 4.5v4.8h4.8" />
      <path d="M5 14a7.5 7.5 0 1 0 1.8-7.8L4.5 9.3" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  chevronDown: <path d="m6 9.5 6 6 6-6" />,
  chevronRight: <path d="m9.5 6 6 6-6 6" />,
  chevronLeft: <path d="m14.5 6-6 6 6 6" />,
  shield: (
    <>
      <path d="M12 2.8 4.5 6v5.7c0 4.4 3 8.2 7.5 9.5 4.5-1.3 7.5-5.1 7.5-9.5V6L12 2.8Z" />
      <path d="m8.8 12 2.2 2.2 4.2-4.4" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
      <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7M12 14.5v2.5" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5M12 7.6h.01" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 5v5h-5M4 19v-5h5" />
      <path d="M6.3 9a7.5 7.5 0 0 1 12.4-2.7L20 10M4 14l1.3 3.7A7.5 7.5 0 0 0 17.7 15" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v11M7.5 10.8 12 15.3l4.5-4.5" />
      <path d="M4.5 19.5h15" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
    </>
  ),
  external: (
    <>
      <path d="M13 5h6v6M19 5l-8.5 8.5" />
      <path d="M18 14v4a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 18V8a1.5 1.5 0 0 1 1.5-1.5H10" />
    </>
  ),
  panel: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="M9.5 4.5v15" />
    </>
  ),
  merge: (
    <>
      <path d="M6 4v5a4 4 0 0 0 4 4h8M6 20v-5a4 4 0 0 1 4-4" />
      <path d="m15 10 3 3-3 3" />
    </>
  ),
  tag: (
    <>
      <path d="M3.5 11.5V4.5h7l9.5 9.5-7 7-9.5-9.5Z" />
      <circle cx="7.8" cy="8.3" r="1.2" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5.3l3.3 2" />
    </>
  ),
  cloud: <path d="M7 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 17.9 10a4.25 4.25 0 0 1-.6 8.5H7Z" />,
  cpu: (
    <>
      <rect x="6.5" y="6.5" width="11" height="11" rx="2" />
      <rect x="9.8" y="9.8" width="4.4" height="4.4" rx="0.8" />
      <path d="M9 3.5v3M15 3.5v3M9 17.5v3M15 17.5v3M3.5 9h3M3.5 15h3M17.5 9h3M17.5 15h3" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="15.5" r="3.5" />
      <path d="m10.6 13 8.4-8.4M16 7.5l2.5 2.5M13.5 10l2 2" />
    </>
  ),
  trash: (
    <>
      <path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12" />
      <path d="M10 11v5.5M14 11v5.5" />
    </>
  ),
  languages: (
    <>
      <path d="M4 5.5h9M8.5 3.5v2M11 5.5c-.8 3.3-3 6.1-6.5 7.5M6.3 8.3c1 2 2.3 3.4 4.2 4.3" />
      <path d="m13 20 4-10 4 10M14.4 16.8h5.2" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7h16M4 12h16M4 17h16" />
      <circle cx="8" cy="7" r="2" />
      <circle cx="15" cy="12" r="2" />
      <circle cx="10" cy="17" r="2" />
    </>
  ),
  list: <path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />,
};

interface IconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 18, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {paths[name]}
    </svg>
  );
}

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="brand-mark"
    >
      <defs>
        <linearGradient
          id="ultron-obsidian"
          x1="6"
          y1="4"
          x2="58"
          y2="62"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#252a3a" />
          <stop offset="0.5" stopColor="#11141f" />
          <stop offset="1" stopColor="#05060b" />
        </linearGradient>
        <linearGradient
          id="ultron-rim"
          x1="4"
          y1="4"
          x2="60"
          y2="60"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#22d3ee" stopOpacity="0.8" />
          <stop offset="0.5" stopColor="#5b6478" stopOpacity="0.3" />
          <stop offset="1" stopColor="#ff2d55" stopOpacity="0.8" />
        </linearGradient>
        <linearGradient
          id="ultron-crimson"
          x1="14"
          y1="10"
          x2="52"
          y2="56"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#ff5a36" />
          <stop offset="0.55" stopColor="#ff2d55" />
          <stop offset="1" stopColor="#c8102e" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#ultron-obsidian)" />
      <rect
        x="2.5"
        y="2.5"
        width="59"
        height="59"
        rx="13"
        fill="none"
        stroke="url(#ultron-rim)"
        strokeWidth="1.2"
      />
      <path
        d="M32 10.5A21.5 21.5 0 0 1 50.6 21.2"
        stroke="url(#ultron-crimson)"
        strokeWidth="4.4"
        strokeLinecap="round"
      />
      <path
        d="M32 53.5A21.5 21.5 0 0 1 13.4 42.8"
        stroke="url(#ultron-crimson)"
        strokeWidth="4.4"
        strokeLinecap="round"
      />
      <path
        d="M16.5 29.5A15.6 15.6 0 0 1 28 17.8"
        stroke="#22d3ee"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.9"
      />
      <path
        d="M47.5 34.5A15.6 15.6 0 0 1 36 46.2"
        stroke="#22d3ee"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.9"
      />
      <path
        d="M22 22.5V34.5C22 40.2 25.8 44 32 44C38.2 44 42 40.2 42 34.5V22.5"
        stroke="#e6ebf5"
        strokeWidth="5.2"
        strokeLinecap="round"
      />
      <path d="M32 28.5 36.2 34.5 32 40.5 27.8 34.5Z" fill="url(#ultron-crimson)" />
      <circle cx="32" cy="34.5" r="1.5" fill="#22d3ee" />
    </svg>
  );
}

export function formatIcon(format: string | null | undefined): IconName {
  switch (format) {
    case "pdf":
      return "filePdf";
    case "image":
      return "fileImage";
    case "docx":
      return "fileDoc";
    case "xlsx":
      return "fileSheet";
    default:
      return "file";
  }
}
