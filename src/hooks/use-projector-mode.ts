"use client";

import { useCallback, useEffect, useState } from "react";

export function useProjectorMode() {
  const [projectorMode, setProjectorMode] = useState(false);

  useEffect(() => {
    function handleFullscreenChange() {
      if (!document.fullscreenElement) {
        setProjectorMode(false);
      }
    }

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    if (!projectorMode) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [projectorMode]);

  const enterProjectorMode = useCallback(async () => {
    setProjectorMode(true);
    try {
      if (
        typeof document !== "undefined" &&
        !document.fullscreenElement &&
        document.documentElement.requestFullscreen
      ) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Browser may block fullscreen in some contexts; full-viewport overlay still applies
    }
  }, []);

  const exitProjectorMode = useCallback(async () => {
    setProjectorMode(false);
    try {
      if (
        typeof document !== "undefined" &&
        document.fullscreenElement &&
        document.exitFullscreen
      ) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  }, []);

  const toggleProjectorMode = useCallback(() => {
    if (projectorMode) {
      void exitProjectorMode();
    } else {
      void enterProjectorMode();
    }
  }, [projectorMode, enterProjectorMode, exitProjectorMode]);

  return {
    projectorMode,
    toggleProjectorMode,
    enterProjectorMode,
    exitProjectorMode,
  };
}
