// One icon set: 24px grid, 1.6 stroke, round caps. Decorative by default (aria-hidden); controls carry the label.
import React from 'react';

const make = (d: React.ReactNode) => ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{d}</svg>
);

export const HomeIcon = make(<><path d="M3.5 10.5 12 4l8.5 6.5" /><path d="M5.5 9v10.5h13V9" /><path d="M10 19.5v-5h4v5" /></>);
export const SparkIcon = make(<><path d="M11 3.5l1.9 5.6 5.6 1.9-5.6 1.9L11 18.5l-1.9-5.6L3.5 11l5.6-1.9z" /><path d="M18.5 15.5v5M16 18h5" /></>);
export const HangerIcon = make(<><path d="M12 7.5a2 2 0 1 1 2-2" /><path d="M12 7.5v1.2L3.6 15a1.5 1.5 0 0 0 .9 2.7h15a1.5 1.5 0 0 0 .9-2.7L12 8.7" /></>);
export const ChatIcon = make(<><path d="M4.5 5.5h15v10h-8l-4.5 3.5v-3.5H4.5z" /><path d="M8.5 10.5h7" /></>);
export const BookIcon = make(<><path d="M4.5 5.5c2.5-1 5-1 7.5.5v13c-2.5-1.5-5-1.5-7.5-.5z" /><path d="M19.5 5.5c-2.5-1-5-1-7.5.5v13c2.5-1.5 5-1.5 7.5-.5z" /></>);
export const TrendIcon = make(<><path d="M3.5 17.5 9 12l3.5 3.5 8-8" /><path d="M15 7.5h5.5V13" /></>);
export const UserIcon = make(<><circle cx="12" cy="8.5" r="3.5" /><path d="M5 19.5c1.2-3.3 3.8-5 7-5s5.8 1.7 7 5" /></>);
export const MoreIcon = make(<><circle cx="5.5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18.5" cy="12" r="1.2" /></>);
export const ShieldIcon = make(<><path d="M12 3.5 5 6v5.5c0 4.2 3 7.4 7 9 4-1.6 7-4.8 7-9V6z" /><path d="m9 12 2 2 4-4" /></>);
export const MoonIcon = make(<path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z" />);
export const SunIcon = make(<><circle cx="12" cy="12" r="3.5" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></>);
export const LogoutIcon = make(<><path d="M14 4.5H6.5v15H14" /><path d="M10.5 12h10M17 8.5l3.5 3.5-3.5 3.5" /></>);
export const ArrowLeftIcon = make(<path d="M19 12H5m6-6-6 6 6 6" />);
export const CheckIcon = make(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const CloseIcon = make(<path d="M6 6l12 12M18 6 6 18" />);
export const PlusIcon = make(<path d="M12 5v14M5 12h14" />);
export const PencilIcon = make(<><path d="M15.5 5.5 18.5 8.5 9 18H6v-3z" /><path d="m13.5 7.5 3 3" /></>);
export const TrashIcon = make(<><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5" /></>);
export const SearchIcon = make(<><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></>);
export const ExternalIcon = make(<><path d="M13.5 4.5h6v6M19.5 4.5 11 13" /><path d="M17.5 14v5.5h-13v-13H10" /></>);
export const SendIcon = make(<path d="M4.5 12 19.5 5l-4 14-3.5-5.5zM12 13.5l7.5-8.5" />);
export const ShuffleIcon = make(<><path d="M4 7h3.5c4.5 0 4.5 10 9 10H20M17.5 14.5 20 17l-2.5 2.5" /><path d="M4 17h3.5c1.4 0 2.3-.9 3-2.2M13.5 9.2c.7-1.3 1.6-2.2 3-2.2H20M17.5 4.5 20 7l-2.5 2.5" /></>);
export const EyeIcon = make(<><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>);
export const EyeOffIcon = make(<><path d="M4 4l16 16" /><path d="M10 6c.6-.1 1.3-.5 2-.5 6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.7 3.4M6.6 7.6C4 9.4 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1" /></>);
export const CameraIcon = make(<><path d="M4 8.5h3l1.5-2.5h7L17 8.5h3v10H4z" /><circle cx="12" cy="13" r="3.2" /></>);
export const DownloadIcon = make(<><path d="M12 4.5v10M7.5 10l4.5 4.5 4.5-4.5" /><path d="M5 19.5h14" /></>);
export const AlertIcon = make(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v5.5M12 16.2v.3" /></>);
export const BookmarkIcon = make(<path d="M6.5 4.5h11v15L12 15.5l-5.5 4z" />);
export const ClockIcon = make(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
export const CompassIcon = make(<><circle cx="12" cy="12" r="8.5" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></>);
export const ThumbUpIcon = make(<><path d="M7.5 10.5v9h-3v-9z" /><path d="M7.5 10.5 11 4.5c1.3 0 2.2 1 2 2.3l-.5 3.2h5.2a1.8 1.8 0 0 1 1.8 2.1l-1.1 6a1.8 1.8 0 0 1-1.8 1.4H7.5" /></>);
export const ThumbDownIcon = make(<><path d="M7.5 13.5v-9h-3v9z" /><path d="M7.5 13.5 11 19.5c1.3 0 2.2-1 2-2.3l-.5-3.2h5.2a1.8 1.8 0 0 0 1.8-2.1l-1.1-6a1.8 1.8 0 0 0-1.8-1.4H7.5" /></>);
export const SwapIcon = make(<><path d="M5 8.5h13M14.5 5 18 8.5 14.5 12" /><path d="M19 15.5H6M9.5 12 6 15.5 9.5 19" /></>);
export const PaletteIcon = make(<><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.3-1.6-1.3-2.8 0-1 .8-1.5 1.8-1.5h2.2a4 4 0 0 0 4-4c0-3.9-3.8-7-8.5-7z" /><circle cx="7.8" cy="11" r="1" /><circle cx="10.5" cy="7.5" r="1" /><circle cx="14.8" cy="7.8" r="1" /></>);
export const BagIcon = make(<><path d="M5.5 8h13l-1 12h-11z" /><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5" /></>);
export const HeartIcon = make(<path d="M12 19.5s-7.5-4.4-7.5-9.8A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.4c0 5.4-7.5 9.8-7.5 9.8z" />);
export const FilterIcon = make(<><path d="M4 7h16M7 12h10M10 17h4" /></>);
export const ColumnsIcon = make(<><path d="M4.5 5.5h15v13h-15z" /><path d="M9.5 5.5v13M14.5 5.5v13" /></>);
export const ImageIcon = make(<><path d="M4.5 5.5h15v13h-15z" /><path d="m4.5 15.5 4-4 3.5 3.5 2.5-2.5 5 4.5" /><circle cx="15" cy="9" r="1.4" /></>);
export const MinusIcon = make(<path d="M5 12h14" />);
export const RefreshIcon = make(<><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" /><path d="M19.5 4.5v4h-4" /></>);
export const LayersIcon = make(<><path d="m12 4.5 8 4-8 4-8-4z" /><path d="m4 12.5 8 4 8-4" /></>);
export const GridIcon = make(<><path d="M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z" /></>);
export const ChevronLeftIcon = make(<path d="m14.5 6-6 6 6 6" />);
export const ChevronRightIcon = make(<path d="m9.5 6 6 6-6 6" />);
