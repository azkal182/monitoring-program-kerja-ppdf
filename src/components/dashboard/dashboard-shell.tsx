"use client";

import { Minimize2 } from "lucide-react";

import { DashboardSidebar } from "@/components/dashboard/sidebar";
import { DashboardLayoutHeader } from "@/components/dashboard/layout-header";
import { OperationalGate } from "@/components/dashboard/operational-gate";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import {
  ProjectorProvider,
  useProjectorMode,
} from "@/contexts/projector-context";
import { cn } from "@/lib/utils";

function DashboardShellInner({ children }: { children: React.ReactNode }) {
  const { projectorMode, exitProjectorMode } = useProjectorMode();

  return (
    <SidebarProvider>
      {!projectorMode && <DashboardSidebar />}
      <SidebarInset>
        {!projectorMode && <DashboardLayoutHeader />}
        <div
          className={cn(
            "flex flex-1 flex-col",
            projectorMode ? "min-h-svh bg-background" : "bg-muted/20"
          )}
        >
          <div
            className={cn(
              "mx-auto w-full flex-1 space-y-6",
              projectorMode
                ? "max-w-none px-4 py-4 lg:px-6"
                : "max-w-7xl px-4 py-6 sm:px-6 lg:px-8"
            )}
          >
            <OperationalGate area="dashboard">{children}</OperationalGate>
          </div>
        </div>
      </SidebarInset>

      {projectorMode && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => void exitProjectorMode()}
          className="fixed right-4 bottom-4 z-40 shadow-md ring-1 ring-border opacity-85 hover:opacity-100"
          title="Keluar Mode Proyektor (ESC)"
        >
          <Minimize2 className="mr-1.5 h-3.5 w-3.5" />
          Keluar Proyektor
        </Button>
      )}
    </SidebarProvider>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <ProjectorProvider>
      <DashboardShellInner>{children}</DashboardShellInner>
    </ProjectorProvider>
  );
}
