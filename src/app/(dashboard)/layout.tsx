import { DashboardSidebar } from "@/components/dashboard/sidebar";
import { DashboardLayoutHeader } from "@/components/dashboard/layout-header";
import { OperationalGate } from "@/components/dashboard/operational-gate";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider>
      <DashboardSidebar />
      <SidebarInset>
        <DashboardLayoutHeader />
        <div className="flex flex-1 flex-col bg-muted/20">
          <div className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
            <OperationalGate area="dashboard">{children}</OperationalGate>
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
