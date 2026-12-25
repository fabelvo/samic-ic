import { useCallback, useEffect, useState, type RefObject } from 'react';

export function useFullscreen(targetRef: RefObject<HTMLElement | null>) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      } else if (document.fullscreenElement === targetRef.current) {
        setIsFullscreen(true);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen && !document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [targetRef, isFullscreen]);

  const toggleFullscreen = useCallback(async () => {
    const el = targetRef.current;
    if (!el) return;

    if (isFullscreen) {
      if (document.fullscreenElement === el) {
        try {
          await document.exitFullscreen();
        } catch {
          // ignore
        }
      }
      setIsFullscreen(false);
      return;
    }

    // Try native Fullscreen API first; if unsupported or silently ignored, seamlessly expand CSS fixed fullscreen
    setIsFullscreen(true);
    if (el.requestFullscreen) {
      try {
        await el.requestFullscreen();
      } catch {
        // CSS .is-fullscreen fallback remains active
      }
    }
  }, [targetRef, isFullscreen]);

  return { isFullscreen, toggleFullscreen };
}
