import React from 'react';
import { createPortal } from 'react-dom';

/**
 * Renders children into document.body so backdrop/positioning is not
 * constrained by any ancestor with `transform`, `filter`, or `overflow`
 * (e.g. the dashboard sidebar layout).
 */
export const ModalPortal: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(children, document.body);
};
