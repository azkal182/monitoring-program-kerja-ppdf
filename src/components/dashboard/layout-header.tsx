"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

type Crumb = {
  label: string;
  href?: string;
};

function getBreadcrumbs(pathname: string): Crumb[] {
  if (pathname === "/dashboard" || pathname === "/dashboard/") {
    return [{ label: "Dashboard" }];
  }

  const base: Crumb = { label: "Dashboard", href: "/dashboard" };

  if (pathname.startsWith("/dashboard/monitoring")) {
    return [base, { label: "Monitoring" }];
  }
  if (pathname.startsWith("/dashboard/today")) {
    return [base, { label: "Laporan Hari Ini" }];
  }
  if (pathname.startsWith("/dashboard/divisions/")) {
    return [
      base,
      { label: "Departemen", href: "/dashboard/divisions" },
      { label: "Detail Departemen" },
    ];
  }
  if (pathname.startsWith("/dashboard/divisions")) {
    return [base, { label: "Departemen" }];
  }
  if (pathname.startsWith("/dashboard/users")) {
    return [base, { label: "Pengguna" }];
  }
  if (pathname.startsWith("/dashboard/programs")) {
    return [base, { label: "Program Kerja" }];
  }
  if (pathname.startsWith("/dashboard/kepengurusan/setoran")) {
    return [
      base,
      { label: "Kepengurusan", href: "/dashboard/kepengurusan" },
      { label: "Setoran Kandidat" },
    ];
  }
  if (pathname.startsWith("/dashboard/kepengurusan/konsolidasi/ganda")) {
    return [
      base,
      { label: "Kepengurusan", href: "/dashboard/kepengurusan" },
      { label: "Rapat Konsolidasi", href: "/dashboard/kepengurusan/konsolidasi" },
      { label: "Pengajuan Ganda" },
    ];
  }
  if (pathname.startsWith("/dashboard/kepengurusan/konsolidasi")) {
    return [
      base,
      { label: "Kepengurusan", href: "/dashboard/kepengurusan" },
      { label: "Rapat Konsolidasi" },
    ];
  }
  if (pathname.startsWith("/dashboard/kepengurusan/pengurus-lama")) {
    return [
      base,
      { label: "Kepengurusan", href: "/dashboard/kepengurusan" },
      { label: "Pengurus Lama" },
    ];
  }
  if (pathname.startsWith("/dashboard/kepengurusan")) {
    return [base, { label: "Struktur & Periode" }];
  }
  if (pathname.startsWith("/dashboard/schedules")) {
    return [base, { label: "Jadwal Harian" }];
  }
  if (pathname.startsWith("/dashboard/calendar")) {
    return [base, { label: "Kalender" }];
  }
  if (pathname.startsWith("/dashboard/deadlines")) {
    return [base, { label: "Deadline" }];
  }
  if (pathname.startsWith("/dashboard/tasks")) {
    return [base, { label: "Tugas" }];
  }
  if (pathname.startsWith("/dashboard/agendas")) {
    return [base, { label: "Agenda" }];
  }
  if (pathname.startsWith("/dashboard/push-notifications")) {
    return [base, { label: "Notifikasi Push" }];
  }
  if (pathname.startsWith("/dashboard/sessions/")) {
    return [
      base,
      { label: "Jadwal Harian", href: "/dashboard/schedules" },
      { label: "Detail Sesi" },
    ];
  }

  return [base];
}

export function DashboardLayoutHeader() {
  const pathname = usePathname();
  const crumbs = getBreadcrumbs(pathname);

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/65">
      <SidebarTrigger className="-ml-1" />
      <Separator
        orientation="vertical"
        className="mr-2 data-[orientation=vertical]:h-4"
      />
      <Breadcrumb>
        <BreadcrumbList>
          {crumbs.map((crumb, idx) => {
            const isLast = idx === crumbs.length - 1;
            return (
              <React.Fragment key={`${crumb.label}-${idx}`}>
                <BreadcrumbItem className={idx === 0 && crumbs.length > 1 ? "hidden sm:inline-flex" : undefined}>
                  {isLast || !crumb.href ? (
                    <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink asChild>
                      <Link href={crumb.href}>{crumb.label}</Link>
                    </BreadcrumbLink>
                  )}
                </BreadcrumbItem>
                {!isLast && (
                  <BreadcrumbSeparator
                    className={idx === 0 ? "hidden sm:list-item" : undefined}
                  />
                )}
              </React.Fragment>
            );
          })}
        </BreadcrumbList>
      </Breadcrumb>
    </header>
  );
}
