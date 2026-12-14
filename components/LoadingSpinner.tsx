import React from 'react';

/** A hairline indeterminate bar in ink, with a status line for screen readers. */
export const LoadingSpinner: React.FC<{ text?: string }> = ({ text }) => (
  <div role="status" className="flex flex-col items-center gap-4 py-10">
    <div className="w-32 h-px bg-line overflow-hidden">
      <div className="h-full w-1/3 bg-ink animate-[slide_1.2s_cubic-bezier(0.65,0,0.35,1)_infinite]" />
    </div>
    <p className="text-sm text-ink-3">{text ?? 'Loading'}</p>
    <style>{`@keyframes slide { 0% { transform: translateX(-100%); } 100% { transform: translateX(300%); } }`}</style>
  </div>
);
