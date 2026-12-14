// Motion tokens: every duration, curve and spring the screens use comes from here.
// MotionConfig reducedMotion="user" (App.tsx) turns transforms off for people who ask for less motion; opacity stays.
export const ease = {
  out: [0.23, 1, 0.32, 1] as const,      // entering, responding to a tap
  inOut: [0.77, 0, 0.175, 1] as const,   // moving on screen
  drawer: [0.32, 0.72, 0, 1] as const,   // sheets and drawers
};

export const dur = { fast: 0.16, base: 0.24, slow: 0.42, reveal: 0.7 };

export const springs = {
  snappy: { type: 'spring', stiffness: 380, damping: 32 } as const,
  gentle: { type: 'spring', stiffness: 160, damping: 22 } as const,
  pop: { type: 'spring', stiffness: 520, damping: 18 } as const, // the favourite heart
};

/** A page arriving: fade with a short rise. */
export const pageIn = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: dur.base, ease: ease.out },
};

/** A garment changing inside a look: cross-fade with a little blur, so the swap reads as one movement. */
export const swapIn = {
  initial: { opacity: 0, filter: 'blur(6px)', scale: 0.98 },
  animate: { opacity: 1, filter: 'blur(0px)', scale: 1 },
  exit: { opacity: 0, filter: 'blur(6px)', scale: 1.01 },
  transition: { duration: dur.base, ease: ease.out },
};
