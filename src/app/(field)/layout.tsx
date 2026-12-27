"use client";

import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import {
  ArrowLeft,
  CalendarCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  UserCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePushNotifications } from "@/hooks/use-push-notifications";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { OperationalGate } from "@/components/dashboard/operational-gate";

export default function FieldLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session } = useSession();
  const { cleanupCurrentDevice } = usePushNotifications();
  const canAccessDashboard = session?.user?.role !== "ANGGOTA";

  const handleSignOut = async () => {
    try {
      await cleanupCurrentDevice();
    } catch {
      // ignore cleanup error and continue sign out
    }

    await signOut({ callbackUrl: "/login" });
  };

  return (
    <div className="flex min-h-svh flex-col bg-muted/30">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto flex h-14 w-full max-w-lg items-center gap-2 px-4">
          <div className="flex items-center gap-1.5">
            <Sheet>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="sm:hidden"
                  aria-label="Buka menu navigasi"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-4">
                <SheetHeader className="text-left">
                  <SheetTitle>Pelaporan Lapangan</SheetTitle>
                  <SheetDescription>
                    {session?.user?.divisionName || "Akses cepat petugas"}
                  </SheetDescription>
                </SheetHeader>
                <div className="mt-4 flex flex-col gap-2">
                  <Button asChild variant="secondary" className="w-full justify-start">
                    <Link href="/field/today">
                      <CalendarCheck2 className="mr-2 h-4 w-4" />
                      Jadwal Hari Ini
                    </Link>
                  </Button>
                  {canAccessDashboard && (
                    <Button asChild variant="outline" className="w-full justify-start">
                      <Link href="/dashboard">
                        <LayoutDashboard className="mr-2 h-4 w-4" />
                        Kembali ke Dashboard
                      </Link>
                    </Button>
                  )}
                  {session?.user && (
                    <Button
                      variant="destructive"
                      className="mt-4 w-full justify-start"
                      onClick={() => void handleSignOut()}
                    >
                      <LogOut className="mr-2 h-4 w-4" />
                      Keluar Akun
                    </Button>
                  )}
                </div>
              </SheetContent>
            </Sheet>

            {canAccessDashboard && (
              <Button
                variant="ghost"
                size="icon"
                asChild
                className="hidden sm:inline-flex"
                aria-label="Kembali ke dashboard"
              >
                <Link href="/dashboard">
                  <ArrowLeft className="h-5 w-5" />
                </Link>
              </Button>
            )}
          </div>

          <div className="flex flex-1 flex-col min-w-0">
            <h1 className="text-sm font-semibold leading-tight truncate sm:text-base">
              Pelaporan Lapangan
            </h1>
            <p className="text-xs text-muted-foreground truncate">
              {session?.user?.divisionName || "Semua Departemen"}
            </p>
          </div>

          {session?.user && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 px-2 max-w-[140px] sm:max-w-none"
                >
                  <UserCircle2 className="h-5 w-5 shrink-0" />
                  <span className="truncate text-xs font-medium sm:text-sm">
                    {session.user.name}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold">{session.user.name}</p>
                    <p className="text-xs text-muted-foreground">
                      @{session.user.username}
                    </p>
                    {session.user.divisionName && (
                      <Badge variant="secondary" className="mt-1 w-fit">
                        {session.user.divisionName}
                      </Badge>
                    )}
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {canAccessDashboard && (
                  <DropdownMenuItem asChild>
                    <Link href="/dashboard">
                      <LayoutDashboard className="mr-2 h-4 w-4" />
                      Dashboard
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  onClick={() => void handleSignOut()}
                  className="text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Keluar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      <main className="flex-1">
        <div className="mx-auto w-full max-w-lg px-4 py-4 pb-8">
          <OperationalGate area="field">{children}</OperationalGate>
        </div>
      </main>
    </div>
  );
}
