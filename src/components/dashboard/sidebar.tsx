"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import {
  LayoutDashboard,
  Building2,
  Users,
  ClipboardList,
  Calendar,
  CalendarClock,
  BarChart3,
  LogOut,
  ChevronsUpDown,
  Bell,
  UsersRound,
  UserPlus,
  Scale,
  FileSpreadsheet,
  CheckSquare,
  CalendarDays,
  ClipboardCheck,
  CalendarCheck2,
  Award,
  FilePlus2,
} from "lucide-react";

import { usePushNotifications } from "@/hooks/use-push-notifications";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";

type NavigationItem = {
  name: string;
  href: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
  roles?: Array<"ADMIN" | "KOORDINATOR" | "ANGGOTA">;
  exact?: boolean;
};

type NavigationGroup = {
  title: string;
  items: NavigationItem[];
};

const navigationGroups: NavigationGroup[] = [
  {
    title: "Utama",
    items: [
      {
        name: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
        exact: true,
      },
      {
        name: "Monitoring",
        href: "/dashboard/monitoring",
        icon: BarChart3,
      },
      {
        name: "Evaluasi Bulanan",
        href: "/dashboard/evaluasi",
        icon: Award,
        roles: ["ADMIN", "KOORDINATOR"],
      },
      {
        name: "Laporan Hari Ini",
        href: "/dashboard/today",
        icon: ClipboardList,
        roles: ["KOORDINATOR"],
      },
    ],
  },
  {
    title: "Manajemen",
    items: [
      {
        name: "Departemen",
        href: "/dashboard/divisions",
        icon: Building2,
        adminOnly: true,
      },
      {
        name: "Pengguna",
        href: "/dashboard/users",
        icon: Users,
        adminOnly: true,
      },
      {
        name: "Setoran Draf RPK",
        href: "/dashboard/rpk/setoran",
        icon: FilePlus2,
        roles: ["ADMIN", "KOORDINATOR"],
      },
      {
        name: "Rapat Program Kerja (RPK)",
        href: "/dashboard/rpk",
        icon: ClipboardCheck,
        roles: ["ADMIN", "KOORDINATOR"],
        exact: true,
      },
      {
        name: "Validasi Bulanan",
        href: "/dashboard/validasi-bulanan",
        icon: CalendarCheck2,
        roles: ["ADMIN", "KOORDINATOR"],
      },
      {
        name: "Program Kerja",
        href: "/dashboard/programs",
        icon: ClipboardList,
      },
    ],
  },
  {
    title: "Kepengurusan",
    items: [
      {
        name: "Struktur & Periode",
        href: "/dashboard/kepengurusan",
        icon: UsersRound,
        exact: true,
      },
      {
        name: "Setoran Kandidat",
        href: "/dashboard/kepengurusan/setoran",
        icon: UserPlus,
      },
      {
        name: "Rapat Konsolidasi",
        href: "/dashboard/kepengurusan/konsolidasi",
        icon: Scale,
      },
      {
        name: "Pengurus Lama",
        href: "/dashboard/kepengurusan/pengurus-lama",
        icon: FileSpreadsheet,
      },
    ],
  },
  {
    title: "Operasional",
    items: [
      { name: "Jadwal", href: "/dashboard/schedules", icon: Calendar },
      { name: "Kalender", href: "/dashboard/calendar", icon: CalendarDays },
      { name: "Deadline", href: "/dashboard/deadlines", icon: CalendarClock },
      { name: "Tugas", href: "/dashboard/tasks", icon: CheckSquare },
      { name: "Agenda", href: "/dashboard/agendas", icon: CalendarClock },
      {
        name: "Notifikasi",
        href: "/dashboard/push-notifications",
        icon: Bell,
        adminOnly: true,
      },
    ],
  },
];

export function DashboardSidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { cleanupCurrentDevice } = usePushNotifications();
  const { isMobile, setOpenMobile } = useSidebar();

  const user = session?.user;
  const isAdmin = user?.role === "ADMIN";
  const role = user?.role;

  const initials =
    user?.name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "U";

  const roleLabel = user
    ? {
        ADMIN: "Admin",
        KOORDINATOR: "Koordinator",
        ANGGOTA: "Anggota",
      }[user.role]
    : "";

  const handleSignOut = async () => {
    try {
      await cleanupCurrentDevice();
    } catch {
      // ignore cleanup error and continue sign out
    }
    await signOut({ callbackUrl: "/login" });
  };

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip="KHIDMAH PPDF">
              <Link
                href="/dashboard"
                onClick={() => {
                  if (isMobile) setOpenMobile(false);
                }}
              >
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary/10">
                  <Image
                    src="/logo.png"
                    alt="Khidmah Logo"
                    width={24}
                    height={24}
                    className="object-contain"
                  />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">KHIDMAH</span>
                  <span className="truncate text-xs text-muted-foreground">
                    Monitoring PPDF
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {navigationGroups.map((group) => {
          const visibleItems = group.items.filter((item) => {
            const passesAdminOnly = !item.adminOnly || isAdmin;
            const passesRoleFilter =
              !item.roles || (role ? item.roles.includes(role) : false);
            return passesAdminOnly && passesRoleFilter;
          });

          if (visibleItems.length === 0) return null;

          return (
            <SidebarGroup key={group.title}>
              <SidebarGroupLabel>{group.title}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {visibleItems.map((item) => {
                    const isActive =
                      pathname === item.href ||
                      (!item.exact &&
                        item.href !== "/dashboard" &&
                        pathname.startsWith(item.href + "/")) ||
                      (item.href === "/dashboard" &&
                        (pathname === "/dashboard" ||
                          pathname === "/dashboard/"));

                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton
                          asChild
                          isActive={isActive}
                          tooltip={item.name}
                        >
                          <Link
                            href={item.href}
                            onClick={() => {
                              if (isMobile) setOpenMobile(false);
                            }}
                          >
                            <item.icon />
                            <span>{item.name}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          );
        })}
      </SidebarContent>

      <SidebarFooter>
        {user && (
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  >
                    <Avatar className="h-8 w-8 rounded-lg">
                      <AvatarFallback className="rounded-lg bg-primary/10 text-primary">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                    <div className="grid flex-1 text-left text-sm leading-tight">
                      <span className="truncate font-semibold">{user.name}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        @{user.username}
                      </span>
                    </div>
                    <ChevronsUpDown className="ml-auto size-4" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  className="w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-lg"
                  side={isMobile ? "bottom" : "right"}
                  align="end"
                  sideOffset={4}
                >
                  <DropdownMenuLabel className="p-0 font-normal">
                    <div className="flex items-center gap-2 px-2 py-2 text-left text-sm">
                      <Avatar className="h-8 w-8 rounded-lg">
                        <AvatarFallback className="rounded-lg bg-primary/10 text-primary">
                          {initials}
                        </AvatarFallback>
                      </Avatar>
                      <div className="grid flex-1 text-left text-sm leading-tight">
                        <span className="truncate font-semibold">
                          {user.name}
                        </span>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary" className="text-[11px]">
                            {roleLabel}
                          </Badge>
                          {user.divisionName && (
                            <span className="truncate text-xs text-muted-foreground">
                              {user.divisionName}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => void handleSignOut()}
                    className="text-destructive focus:text-destructive"
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Keluar
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        )}
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
