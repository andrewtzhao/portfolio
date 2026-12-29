const PATHS = {
  expand: "M14 5h5v5M19 5l-6 6M10 19H5v-5M5 19l6-6",
  close: "M6 6l12 12M18 6L6 18",
  left: "M14.5 6l-6 6 6 6",
  right: "M9.5 6l6 6-6 6",
  sizes: "M4 8v8M20 8v8M4 12h16M7 9.5L4.500 12 7 14.500M17 9.500l2.500 2.500-2.500 2.500",
  look: "M12 4a8 8 0 100 16 8 8 0 000-16zM12 4v16M12 8h6.900M12 12h8M12 16h6.900",
};

/** Icons for looking at things up close. */
export const ViewIcon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
