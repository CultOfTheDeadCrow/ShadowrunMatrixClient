import { useState, useEffect } from 'react';

const CRT_STORAGE_KEY = 'shadowrun-crt-enabled';

/**
 * CRT atmosphere toggle hook.
 *
 * Controls the body.crt-enabled class that activates scanline overlay, flicker,
 * and vignette effects defined in crt.css. Persists user preference across sessions.
 *
 * Default: ON (CRT effects active unless user has explicitly disabled them).
 */
export function useCRTToggle(): { crtEnabled: boolean; toggleCRT: () => void } {
  const [crtEnabled, setCrtEnabled] = useState<boolean>(() => {
    // Default ON — key absent or not explicitly 'false' means CRT is active
    const stored = localStorage.getItem(CRT_STORAGE_KEY);
    return stored !== 'false';
  });

  // Synchronize body class and persist on every state change
  useEffect(() => {
    if (crtEnabled) {
      document.body.classList.add('crt-enabled');
    } else {
      document.body.classList.remove('crt-enabled');
    }
    localStorage.setItem(CRT_STORAGE_KEY, crtEnabled ? 'true' : 'false');
  }, [crtEnabled]);

  // Mount synchronization: ensures body class matches localStorage state
  // Handles SSR or cases where the body class wasn't applied from a prior session
  useEffect(() => {
    const stored = localStorage.getItem(CRT_STORAGE_KEY);
    const shouldEnable = stored !== 'false';
    if (shouldEnable) {
      document.body.classList.add('crt-enabled');
    } else {
      document.body.classList.remove('crt-enabled');
    }
  }, []);

  const toggleCRT = () => {
    setCrtEnabled((prev) => !prev);
  };

  return { crtEnabled, toggleCRT };
}
