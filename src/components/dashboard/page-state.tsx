import { isValidElement, type ComponentType, type ReactNode } from "react";
import { AlertTriangle, Inbox } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";

type LoadingStateProps = {
  label?: string;
  className?: string;
};

export function LoadingState({
  label = "Memuat data...",
  className,
}: LoadingStateProps) {
  return (
    <div className={cn("flex items-center justify-center py-12", className)}>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        <span>{label}</span>
      </div>
    </div>
  );
}

type IconComponent = ComponentType<{ className?: string }>;

type EmptyStateProps = {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode | IconComponent;
  className?: string;
};

function renderEmptyIcon(icon: EmptyStateProps["icon"]): ReactNode {
  if (!icon) {
    return <Inbox className="size-5 text-muted-foreground" />;
  }
  if (isValidElement(icon)) {
    return icon;
  }
  if (
    typeof icon === "function" ||
    (typeof icon === "object" && icon !== null && !Array.isArray(icon))
  ) {
    const Icon = icon as IconComponent;
    return <Icon className="size-5 text-muted-foreground" />;
  }
  return icon;
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: EmptyStateProps) {
  return (
    <Card className={cn("border-dashed shadow-none", className)}>
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">{renderEmptyIcon(icon)}</EmptyMedia>
          <EmptyTitle>{title}</EmptyTitle>
          {description ? (
            <EmptyDescription>{description}</EmptyDescription>
          ) : null}
        </EmptyHeader>
        {action ? <EmptyContent>{action}</EmptyContent> : null}
      </Empty>
    </Card>
  );
}

type ErrorStateProps = {
  title?: string;
  description?: string;
  retryLabel?: string;
  onRetry?: () => void;
  className?: string;
};

export function ErrorState({
  title = "Terjadi kesalahan",
  description = "Silakan coba lagi beberapa saat lagi.",
  retryLabel = "Coba Lagi",
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <Card className={cn("shadow-none", className)}>
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <AlertTriangle className="size-5 text-amber-500" />
          </EmptyMedia>
          <EmptyTitle>{title}</EmptyTitle>
          <EmptyDescription>{description}</EmptyDescription>
        </EmptyHeader>
        {onRetry ? (
          <EmptyContent>
            <Button onClick={onRetry}>{retryLabel}</Button>
          </EmptyContent>
        ) : null}
      </Empty>
    </Card>
  );
}
