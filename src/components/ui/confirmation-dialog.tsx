"use client";

import { AlertTriangle, Info, Trash2, CheckCircle } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type ConfirmationVariant = "danger" | "warning" | "info" | "success";

interface ConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmationVariant;
  loading?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
}

const variantConfig: Record<
  ConfirmationVariant,
  {
    icon: React.ElementType;
    iconClass: string;
    confirmClass: string;
  }
> = {
  danger: {
    icon: Trash2,
    iconClass: "text-destructive bg-destructive/10",
    confirmClass: "bg-destructive hover:bg-destructive/90 text-white",
  },
  warning: {
    icon: AlertTriangle,
    iconClass: "text-amber-500 bg-amber-500/10",
    confirmClass: "bg-amber-500 hover:bg-amber-600 text-white",
  },
  info: {
    icon: Info,
    iconClass: "text-blue-500 bg-blue-500/10",
    confirmClass: "",
  },
  success: {
    icon: CheckCircle,
    iconClass: "text-emerald-500 bg-emerald-500/10",
    confirmClass: "bg-emerald-600 hover:bg-emerald-700 text-white",
  },
};

export const ConfirmationDialog = ({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Konfirmasi",
  cancelLabel = "Batal",
  variant = "danger",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmationDialogProps) => {
  const { icon: Icon, iconClass, confirmClass } = variantConfig[variant];

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-[400px]">
        <AlertDialogHeader className="sm:text-center">
          <div className="flex flex-col items-center gap-3 text-center">
            <div className={cn("rounded-full p-3", iconClass)}>
              <Icon className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <AlertDialogTitle className="text-base">{title}</AlertDialogTitle>
              {description && (
                <AlertDialogDescription className="text-sm">
                  {description}
                </AlertDialogDescription>
              )}
            </div>
          </div>
        </AlertDialogHeader>

        <AlertDialogFooter className="mt-2 sm:justify-center">
          <AlertDialogCancel
            disabled={loading}
            onClick={() => onCancel?.()}
            className="w-full sm:w-auto"
          >
            {cancelLabel}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={loading}
            onClick={() => onConfirm()}
            className={cn("w-full sm:w-auto", confirmClass)}
          >
            {loading ? "Memproses..." : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
