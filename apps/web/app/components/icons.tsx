// Inline stroke icons (no icon-font or network requests).
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 18, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

export const IconBolt = (p: P) => (<Svg {...p}><path d="M13 2.5L4.5 13.5H11l-1 8L19.5 10.5H13z" /></Svg>);
export const IconHeart = (p: P) => (<Svg {...p}><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.3a4.3 4.3 0 017.5 2.5C19.5 15.4 12 20 12 20z" /></Svg>);
export const IconApps = (p: P) => (<Svg {...p}><rect x="4" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2" /></Svg>);
export const IconUsers = (p: P) => (<Svg {...p}><path d="M16 20v-1.5a3.5 3.5 0 00-3.5-3.5h-5A3.5 3.5 0 004 18.5V20" /><circle cx="10" cy="8" r="3.5" /><path d="M20 20v-1.5a3.5 3.5 0 00-2.5-3.35M15.5 4.65a3.5 3.5 0 010 6.7" /></Svg>);
export const IconUser = (p: P) => (<Svg {...p}><path d="M19 20v-1.5a4 4 0 00-4-4H9a4 4 0 00-4 4V20" /><circle cx="12" cy="8" r="3.5" /></Svg>);
export const IconDoc = (p: P) => (<Svg {...p}><rect x="5" y="3.5" width="14" height="17" rx="2" /><path d="M8.5 8h7M8.5 12h7M8.5 16h4" /></Svg>);
export const IconList = (p: P) => (<Svg {...p}><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="3.5" cy="6" r="1" /><circle cx="3.5" cy="12" r="1" /><circle cx="3.5" cy="18" r="1" /></Svg>);
export const IconFlame = (p: P) => (<Svg {...p}><path d="M12 22c4 0 7-2.7 7-7 0-3.6-2.4-6.2-4-8-.5 2-1.6 3.4-3 4 .3-3-1-6-4-8 0 4-4 6.5-4 11 0 4.3 3 8 8 8z" /></Svg>);
export const IconGrid = (p: P) => (<Svg {...p}><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></Svg>);
export const IconBookmark = (p: P & { filled?: boolean }) => { const { filled, ...rest } = p; return (<Svg {...rest}><path d="M6 3.5h12v17l-6-4-6 4z" fill={filled ? "currentColor" : "none"} /></Svg>); };
export const IconChart = (p: P) => (<Svg {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Svg>);
export const IconClock = (p: P) => (<Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Svg>);
export const IconPlug = (p: P) => (<Svg {...p}><path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 01-10 0zM12 16v5" /></Svg>);
export const IconInfo = (p: P) => (<Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8h.01" /></Svg>);
export const IconHistory = (p: P) => (<Svg {...p}><path d="M3.5 12a8.5 8.5 0 102.5-6" /><path d="M3.5 4v4h4" /><path d="M12 8v4l2.5 2" /></Svg>);
export const IconMessage = (p: P) => (<Svg {...p}><path d="M4 5h16v11H9l-5 4z" /></Svg>);
export const IconMail = (p: P) => (<Svg {...p}><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="M4 7l8 6 8-6" /></Svg>);
export const IconSearch = (p: P) => (<Svg {...p}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></Svg>);
export const IconSun = (p: P) => (<Svg {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" /></Svg>);
export const IconMoon = (p: P) => (<Svg {...p}><path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" /></Svg>);
export const IconMonitor = (p: P) => (<Svg {...p}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></Svg>);
export const IconVideo = (p: P) => (<Svg {...p}><rect x="2.5" y="4.5" width="15" height="15" rx="2.5" /><polygon points="10 9.5 15 12 10 14.5 10 9.5" fill="currentColor" stroke="none" /></Svg>);
export const IconArrowLeft = (p: P) => (<Svg {...p}><path d="M19 12H5M11 18l-6-6 6-6" /></Svg>);
export const IconArrowRight = (p: P) => (<Svg {...p}><path d="M5 12h14M13 6l6 6-6 6" /></Svg>);
export const IconArrowUpRight = (p: P) => (<Svg {...p}><path d="M7 17L17 7M8 7h9v9" /></Svg>);
export const IconChevronDown = (p: P) => (<Svg {...p}><path d="M6 9l6 6 6-6" /></Svg>);
export const IconChevronRight = (p: P) => (<Svg {...p}><path d="M9 6l6 6-6 6" /></Svg>);
export const IconExternal = (p: P) => (<Svg {...p}><path d="M14 4h6v6M20 4l-9 9" /><path d="M19 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1h5" /></Svg>);
export const IconDownload = (p: P) => (<Svg {...p}><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></Svg>);
export const IconImage = (p: P) => (<Svg {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="2.5" /><circle cx="9" cy="9" r="1.6" /><path d="M20.5 15.5l-4.5-4.5-9 9.5" /></Svg>);
export const IconShare = (p: P) => (<Svg {...p}><circle cx="18" cy="5.5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="18.5" r="2.5" /><path d="M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1" /></Svg>);
export const IconMenu = (p: P) => (<Svg {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Svg>);
export const IconClose = (p: P) => (<Svg {...p}><path d="M6 6l12 12M18 6L6 18" /></Svg>);
export const IconArrowUp = (p: P) => (<Svg {...p}><path d="M12 19V5M6 11l6-6 6 6" /></Svg>);
export const IconTrendUp = (p: P) => (<Svg {...p}><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></Svg>);
export const IconTrendDown = (p: P) => (<Svg {...p}><path d="M3 7l6 6 4-4 8 8" /><path d="M15 17h6v-6" /></Svg>);
export const IconMinus = (p: P) => (<Svg {...p}><path d="M5 12h14" /></Svg>);
export const IconCheck = (p: P) => (<Svg {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></Svg>);
export const IconCopy = (p: P) => (<Svg {...p}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3" /></Svg>);
export const IconGlobe = (p: P) => (<Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5a13 13 0 010 17M12 3.5a13 13 0 000 17" /></Svg>);
export const IconCode = (p: P) => (<Svg {...p}><path d="M16 18l6-6-6-6M8 6l-6 6 6 6" /></Svg>);
export const IconSend = (p: P) => (<Svg {...p}><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" /></Svg>);
export const IconTrash = (p: P) => (<Svg {...p}><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" /></Svg>);
export const IconFilter = (p: P) => (<Svg {...p}><path d="M4 6h16M7 12h10M10 18h4" /></Svg>);
export const IconSparkles = (p: P) => (
  <Svg {...p}>
    <path d="M12 3l1.9 4.8L18.5 9.5l-4.6 1.7L12 16l-1.9-4.8L5.5 9.5l4.6-1.7z" />
    <path d="M19 15l.9 2.2 2.1.8-2.1.8-.9 2.2-.9-2.2-2.1-.8 2.1-.8z" />
  </Svg>
);

export const IconAlipay = ({ className, size = 18 }: { className?: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
    <path d="M512 64C264.6 64 64 264.6 64 512s200.6 448 448 448 448-200.6 448-448S759.4 64 512 64zm252.3 583.5c-48.4 20.3-108.6 37.8-175.7 51.5 30.6 57.5 73.4 108.7 127.3 147.2-22.1 14.8-49.7 26.3-78.6 34.3-43.2-38.3-78.9-88-104.9-144.3-73.4 17.5-151.7 27.2-227.1 27.2-61.9 0-109.8-19.1-137.9-55.6-25.7-33.5-27.4-78.4-4.8-123.6 22.9-45.7 66.8-77.9 123.6-90.8 77.2-17.5 174.9-19.9 276.7-17.7 2.3-15.1 4-30.8 5.1-46.7H290.1v-62.4h156.4V307.7h-174v-62.4h174v-81.2h70.8v81.2h175.2v62.4h-175.2v59h154.2v62.4h-151.8c-2 23.3-4.9 46.2-8.6 68.3 84-2.8 163.5-1.4 227.4 7.4 21.6 3 34.2 16.4 33.1 35.8-1 19.3-14.7 32.4-31.3 42.9zm-469.7-8.8c-35 8.1-61.7 27.7-75.1 55.3-12.7 26.2-10.9 50.8 5.4 69.2 17.1 19.3 49.3 29.3 93.3 29.3 54.7 0 114.7-7.7 172.9-21.7-10.9-46.7-28-89.8-50.5-127.3-51.5 0.3-100.8-1.2-146 5.2z" />
  </svg>
);

export const IconWechatPay = ({ className, size = 18 }: { className?: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
    <path d="M685.2 384c13.7 0 27.2 1 40.3 3-29.2-132.3-172.9-231-345.5-231-197.8 0-358 128.5-358 287 0 91.2 53.6 172.4 137.5 224.7l-34.4 102.7 122.9-60.8c42.5 11.6 87.8 17.9 135 17.9 13.7 0 27.2-0.6 40.3-1.8-8.2-27.9-12.8-57.2-12.8-87.7 0-140.3 113.8-254 254.7-254z m-197.6-96.6c23.6 0 42.7 19.1 42.7 42.7 0 23.6-19.1 42.7-42.7 42.7-23.6 0-42.7-19.1-42.7-42.7 0-23.6 19.1-42.7 42.7-42.7z m-239.1 85.4c-23.6 0-42.7-19.1-42.7-42.7 0-23.6 19.1-42.7 42.7-42.7 23.6 0 42.7 19.1 42.7 42.7 0 23.6-19.1 42.7-42.7 42.7z m575.5 348.6c0-128.5-128.5-232.7-287-232.7-158.4 0-287 104.2-287 232.7 0 128.5 128.5 232.7 287 232.7 38.3 0 74.8-6.4 107.8-17.9l99.3 49.3-27.8-83c67.9-42.5 110.7-108.5 110.7-181.1z m-376.6-47.1c-19.1 0-34.6-15.5-34.6-34.6 0-19.1 15.5-34.6 34.6-34.6 19.1 0 34.6 15.5 34.6 34.6 0 19.1-15.5 34.6-34.6 34.6z m179.2 0c-19.1 0-34.6-15.5-34.6-34.6 0-19.1 15.5-34.6 34.6-34.6 19.1 0 34.6 15.5 34.6 34.6 0 19.1-15.5 34.6-34.6 34.6z" />
  </svg>
);
