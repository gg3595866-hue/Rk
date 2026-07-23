import { useState, useEffect } from 'react';

/**
 * Helper hooks for forcing dark mode to avoid unstyled white flashes 
 * as the app is purely designed for dark mode.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);
  
  return <>{children}</>;
}
