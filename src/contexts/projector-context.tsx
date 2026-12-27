"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

interface ProjectorContextValue {
  projectorMode: boolean;
  enterProjectorMode: () => Promise<void>;
  exitProjectorMode: () => Promise<void>;
  toggleProjectorMode: () => void;
}

const ProjectorContext = createContext<ProjectorContextValue | null>(null);

export function ProjectorProvider({ children }: { children: React.ReactNode }) {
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
      // Browser may block fullscreen; hidden chrome + full-width layout still applies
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

  return (
    <ProjectorContext.Provider
      value={{
        projectorMode,
        enterProjectorMode,
        exitProjectorMode,
        toggleProjectorMode,
      }}
    >
      {children}
    </ProjectorContext.Provider>
  );
}

export function useProjectorMode(): ProjectorContextValue {
  const ctx = useContext(ProjectorContext);
  if (!ctx) {
    throw new Error("useProjectorMode must be used within a ProjectorProvider");
  }
  return ctx;
}
