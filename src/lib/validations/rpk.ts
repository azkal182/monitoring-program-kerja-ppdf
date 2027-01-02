import { z } from "zod";
import {
  MonthlyOverrideStatus,
  ProgramRequirementType,
  ReportingMethod,
  RpkApprovalStatus,
  ScheduleType,
  SessionStatus,
  TimingMode,
  VerificationStatus,
} from "@/generated/prisma/enums";

const TIME_HH_MM_REGEX = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;

export const scheduleSlotSchema = z.object({
  label: z.string().trim().max(60).optional().default(""),
  time: z
    .string()
    .trim()
    .regex(TIME_HH_MM_REGEX, "Format jam harus HH:mm"),
});

export type ScheduleSlotInput = z.input<typeof scheduleSlotSchema>;

export const rpkCategoryValues = [
  ScheduleType.DAILY,
  ScheduleType.WEEKLY,
  ScheduleType.MONTHLY,
  ScheduleType.INCIDENTAL,
  ScheduleType.CUSTOM,
] as const;

/**
 * Schema for RPK draft submission (Koordinator / Kabinet — substance only!
 * Reporting method, timing mode, tolerance, and live camera are decided by Admin in RPK meeting).
 */
export const rpkDraftBaseSchema = z.object({
  divisionId: z.string().trim().min(1).optional(),
  name: z
    .string()
    .trim()
    .min(2, "Nama program minimal 2 karakter")
    .max(150, "Nama program maksimal 150 karakter"),
  description: z.string().trim().max(2000).optional().nullable(),
  mechanism: z
    .string()
    .trim()
    .min(5, "Mekanisme pelaksanaan minimal 5 karakter")
    .max(4000, "Mekanisme pelaksanaan maksimal 4000 karakter"),
  targetOutcome: z
    .string()
    .trim()
    .min(3, "Target capaian minimal 3 karakter")
    .max(2000, "Target capaian maksimal 2000 karakter"),
  scheduleType: z.enum(rpkCategoryValues),
  scheduleDays: z.array(z.number().int().min(0).max(6)).default([]),
  scheduleMonthDays: z.array(z.number().int().min(1).max(31)).default([]),
  customDates: z.array(z.string().trim().min(1)).default([]),
  scheduleTime: z
    .string()
    .trim()
    .regex(TIME_HH_MM_REGEX, "Format waktu harus HH:mm")
    .optional()
    .nullable()
    .or(z.literal("")),
  scheduleSlots: z
    .array(scheduleSlotSchema)
    .max(10, "Maksimal 10 shift/sesi per hari")
    .optional()
    .nullable(),
});

export const rpkDraftSchema = rpkDraftBaseSchema.superRefine((data, ctx) => {
  if (
    (data.scheduleType === ScheduleType.DAILY ||
      data.scheduleType === ScheduleType.WEEKLY) &&
    data.scheduleDays.length === 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Pilih minimal 1 hari pelaksanaan",
      path: ["scheduleDays"],
    });
  }

  if (
    data.scheduleType === ScheduleType.MONTHLY &&
    data.scheduleMonthDays.length === 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Pilih minimal 1 tanggal pelaksanaan dalam sebulan",
      path: ["scheduleMonthDays"],
    });
  }

  if (
    data.scheduleType === ScheduleType.CUSTOM &&
    data.customDates.length === 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Pilih minimal 1 tanggal khusus",
      path: ["customDates"],
    });
  }
});

export type RpkDraftInput = z.input<typeof rpkDraftSchema>;

export const rpkProgramBaseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama program minimal 2 karakter")
    .max(150, "Nama program maksimal 150 karakter"),
  description: z.string().trim().max(1000).optional().nullable(),
  mechanism: z
    .string()
    .trim()
    .min(5, "Mekanisme pelaksanaan minimal 5 karakter")
    .max(2000, "Mekanisme pelaksanaan maksimal 2000 karakter"),
  targetOutcome: z
    .string()
    .trim()
    .min(3, "Target capaian minimal 3 karakter")
    .max(1000, "Target capaian maksimal 1000 karakter"),
  scheduleType: z.enum(rpkCategoryValues),
  scheduleDays: z.array(z.number().int().min(0).max(6)).default([]),
  scheduleMonthDays: z.array(z.number().int().min(1).max(31)).default([]),
  customDates: z.array(z.string().trim().min(1)).default([]),
  scheduleTime: z
    .string()
    .trim()
    .regex(TIME_HH_MM_REGEX, "Format waktu harus HH:mm")
    .optional()
    .nullable()
    .or(z.literal("")),
  reportingMethod: z.enum([
    ReportingMethod.CHECKLIST,
    ReportingMethod.METRIC,
    ReportingMethod.PROGRESS,
    ReportingMethod.DOCUMENTATION,
  ]),
  timingMode: z.enum([
    TimingMode.SINGLE_CHECKIN,
    TimingMode.START_FINISH_AUTO,
    TimingMode.DEADLINE_TIME,
    TimingMode.DEADLINE_DATE,
    TimingMode.FLEXIBLE,
  ]),
  graceMinutes: z.number().int().min(0).max(60).default(5),
  sessionDurationMinutes: z
    .number()
    .int()
    .min(15, "Durasi sesi minimal 15 menit")
    .max(720, "Durasi sesi maksimal 12 jam (720 menit)")
    .optional()
    .nullable(),
  requireLiveCamera: z.boolean().default(false),
  checklistItems: z
    .array(z.string().trim().min(1, "Item checklist tidak boleh kosong").max(200))
    .max(30, "Maksimal 30 item checklist")
    .optional()
    .nullable(),
  targetMetricValue: z
    .number()
    .positive("Target angka harus lebih dari 0")
    .optional()
    .nullable(),
  targetMetricUnit: z.string().trim().max(50).optional().nullable(),
  requirementType: z
    .enum([ProgramRequirementType.PHOTO, ProgramRequirementType.DOCUMENT])
    .default(ProgramRequirementType.PHOTO),
  minUploads: z.number().int().min(0).max(10).default(1),
  divisionId: z.string().trim().min(1).optional(),
});

export const rpkProgramSchema = rpkProgramBaseSchema.superRefine((data, ctx) => {
  // Schedule validation per category
  if (
    (data.scheduleType === ScheduleType.DAILY ||
      data.scheduleType === ScheduleType.WEEKLY) &&
    data.scheduleDays.length === 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Pilih minimal 1 hari pelaksanaan",
      path: ["scheduleDays"],
    });
  }

  if (
    data.scheduleType === ScheduleType.MONTHLY &&
    data.scheduleMonthDays.length === 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Pilih minimal 1 tanggal pelaksanaan dalam sebulan",
      path: ["scheduleMonthDays"],
    });
  }

  if (
    data.scheduleType === ScheduleType.CUSTOM &&
    data.customDates.length === 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Pilih minimal 1 tanggal khusus",
      path: ["customDates"],
    });
  }

  // Timing mode validation
  const requiresClockTime =
    data.timingMode === TimingMode.SINGLE_CHECKIN ||
    data.timingMode === TimingMode.START_FINISH_AUTO ||
    data.timingMode === TimingMode.DEADLINE_TIME;

  if (requiresClockTime && (!data.scheduleTime || data.scheduleTime === "")) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Jam pelaksanaan wajib diisi untuk mode waktu ini",
      path: ["scheduleTime"],
    });
  }

  // Reporting method validation
  if (
    data.reportingMethod === ReportingMethod.CHECKLIST &&
    (!data.checklistItems || data.checklistItems.length === 0)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Tambahkan minimal 1 item checklist",
      path: ["checklistItems"],
    });
  }

  if (data.reportingMethod === ReportingMethod.METRIC) {
    if (!data.targetMetricValue || data.targetMetricValue <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Nilai target angka wajib diisi",
        path: ["targetMetricValue"],
      });
    }
    if (!data.targetMetricUnit || data.targetMetricUnit.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Satuan target wajib diisi (misal: video, santri, kali)",
        path: ["targetMetricUnit"],
      });
    }
  }
});

export const rpkProgramUpdateSchema = rpkProgramBaseSchema.partial();

export const rpkReviewSchema = z
  .object({
    status: z.enum([
      RpkApprovalStatus.PENDING,
      RpkApprovalStatus.APPROVED,
      RpkApprovalStatus.REVISION_NEEDED,
      RpkApprovalStatus.REJECTED,
    ]),
    reviewNote: z.string().trim().max(1000).optional().nullable(),
    // Admin/Ketua decides reporting & timeliness rules when approving in RPK meeting
    reportingMethod: z
      .enum([
        ReportingMethod.CHECKLIST,
        ReportingMethod.METRIC,
        ReportingMethod.PROGRESS,
        ReportingMethod.DOCUMENTATION,
      ])
      .optional(),
    timingMode: z
      .enum([
        TimingMode.SINGLE_CHECKIN,
        TimingMode.START_FINISH_AUTO,
        TimingMode.DEADLINE_TIME,
        TimingMode.DEADLINE_DATE,
        TimingMode.FLEXIBLE,
      ])
      .optional(),
    graceMinutes: z.number().int().min(0).max(60).optional(),
    sessionDurationMinutes: z.number().int().min(15).max(720).optional().nullable(),
    requireLiveCamera: z.boolean().optional(),
    checklistItems: z
      .array(z.string().trim().min(1).max(200))
      .max(30)
      .optional()
      .nullable(),
    targetMetricValue: z.number().positive().optional().nullable(),
    targetMetricUnit: z.string().trim().max(50).optional().nullable(),
    requirementType: z
      .enum([ProgramRequirementType.PHOTO, ProgramRequirementType.DOCUMENT])
      .optional(),
    minUploads: z.number().int().min(0).max(10).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      (data.status === RpkApprovalStatus.REVISION_NEEDED ||
        data.status === RpkApprovalStatus.REJECTED) &&
      (!data.reviewNote || data.reviewNote.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Catatan wajib diisi saat meminta revisi atau menolak usulan RPK",
        path: ["reviewNote"],
      });
    }

    if (data.status === RpkApprovalStatus.APPROVED) {
      if (!data.reportingMethod) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Model pelaporan wajib ditetapkan saat menyetujui RPK",
          path: ["reportingMethod"],
        });
      }
      if (!data.timingMode) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Mode waktu pelaporan wajib ditetapkan saat menyetujui RPK",
          path: ["timingMode"],
        });
      }
      if (
        data.reportingMethod === ReportingMethod.CHECKLIST &&
        (!data.checklistItems || data.checklistItems.length === 0)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Tambahkan minimal 1 poin checklist untuk model Checklist",
          path: ["checklistItems"],
        });
      }
      if (data.reportingMethod === ReportingMethod.METRIC) {
        if (!data.targetMetricValue || data.targetMetricValue <= 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Target angka wajib diisi untuk model Target Angka",
            path: ["targetMetricValue"],
          });
        }
        if (!data.targetMetricUnit || data.targetMetricUnit.trim().length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Satuan target wajib diisi untuk model Target Angka",
            path: ["targetMetricUnit"],
          });
        }
      }
    }
  });

export const rpkLockSchema = z.object({
  isRpkSubmissionLocked: z.boolean(),
});

export const rpkRatifySchema = z.object({
  rpkRatificationNote: z.string().trim().max(1000).optional(),
});

// ============================================================================
// Monthly Validation Schemas
// ============================================================================

export const monthlyOverrideSchema = z
  .object({
    programId: z.string().trim().min(1, "Program kerja wajib dipilih"),
    status: z.enum([
      MonthlyOverrideStatus.CONTINUE,
      MonthlyOverrideStatus.ADJUSTED,
      MonthlyOverrideStatus.PAUSED,
      MonthlyOverrideStatus.ADDED_INCIDENTAL,
      MonthlyOverrideStatus.AUTO_CONTINUED,
    ]),
    overrideScheduleTime: z
      .string()
      .trim()
      .regex(TIME_HH_MM_REGEX, "Format waktu harus HH:mm")
      .optional()
      .nullable()
      .or(z.literal("")),
    overrideDays: z.array(z.number().int().min(0).max(6)).optional(),
    overrideMonthDays: z.array(z.number().int().min(1).max(31)).optional(),
    overrideCustomDates: z.array(z.string().trim().min(1)).optional(),
    overrideTargetMetric: z.number().positive().optional().nullable(),
    note: z.string().trim().max(1000).optional().nullable(),
    effectiveFrom: z.string().trim().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (
      (data.status === MonthlyOverrideStatus.PAUSED ||
        data.status === MonthlyOverrideStatus.ADJUSTED) &&
      (!data.note || data.note.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Alasan / catatan penyesuaian wajib diisi (minimal 3 karakter)",
        path: ["note"],
      });
    }
  });

export const reopenValidationCycleSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  month: z.number().int().min(1).max(12),
  reopenedReason: z
    .string()
    .trim()
    .min(3, "Alasan buka penyesuaian wajib diisi")
    .max(500),
});

export const lockMonthlyEvaluationSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  month: z.number().int().min(1).max(12),
  lock: z.boolean(),
});

// ============================================================================
// Field Reporting & Verification Schemas
// ============================================================================

export const checklistItemPayloadSchema = z.object({
  label: z.string().trim().min(1).max(200),
  checked: z.boolean(),
});

export const reportAutoSaveSchema = z.object({
  checklistPayload: z.array(checklistItemPayloadSchema).optional().nullable(),
  metricValue: z.number().min(0).optional().nullable(),
  progressPercent: z.number().int().min(0).max(100).optional().nullable(),
  summaryNote: z.string().trim().max(2000).optional().nullable(),
  issueNote: z.string().trim().max(2000).optional().nullable(),
  followUpNote: z.string().trim().max(2000).optional().nullable(),
});

export const reportSubmitSchema = reportAutoSaveSchema
  .extend({
    status: z.enum([
      SessionStatus.COMPLETED,
      SessionStatus.PARTIAL,
      SessionStatus.COMPLETED_WITH_ISSUE,
      SessionStatus.NOT_EXECUTED,
    ]),
  })
  .superRefine((data, ctx) => {
    if (
      (data.status === SessionStatus.COMPLETED_WITH_ISSUE ||
        data.status === SessionStatus.PARTIAL ||
        data.status === SessionStatus.NOT_EXECUTED) &&
      (!data.issueNote || data.issueNote.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Catatan kendala wajib diisi jika status bukan tercapai penuh",
        path: ["issueNote"],
      });
    }
  });

export const reportVerifySchema = z
  .object({
    verificationStatus: z.enum([
      VerificationStatus.UNVERIFIED,
      VerificationStatus.VERIFIED,
      VerificationStatus.INVALID,
    ]),
    verificationNote: z.string().trim().max(1000).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (
      data.verificationStatus === VerificationStatus.INVALID &&
      (!data.verificationNote || data.verificationNote.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Alasan penolakan wajib diisi jika laporan ditandai tidak valid",
        path: ["verificationNote"],
      });
    }
  });

export type RpkProgramInput = z.input<typeof rpkProgramSchema>;
export type RpkProgramUpdateInput = z.input<typeof rpkProgramUpdateSchema>;
export type RpkReviewInput = z.input<typeof rpkReviewSchema>;
export type MonthlyOverrideInput = z.input<typeof monthlyOverrideSchema>;
export type ReopenValidationCycleInput = z.input<
  typeof reopenValidationCycleSchema
>;
export type ReportAutoSaveInput = z.input<typeof reportAutoSaveSchema>;
export type ReportSubmitInput = z.input<typeof reportSubmitSchema>;
export type ReportVerifyInput = z.input<typeof reportVerifySchema>;
