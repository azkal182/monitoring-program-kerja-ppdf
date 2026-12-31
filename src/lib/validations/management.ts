import { z } from "zod";
import {
  CandidateStatus,
  LegacyOfficerFollowUpStatus,
  OfficerPositionType,
} from "@/generated/prisma/enums";

export const createPeriodSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama periode minimal 2 karakter")
    .max(100, "Nama periode maksimal 100 karakter"),
  description: z.string().trim().max(500).optional(),
  copyCabinetsFromActive: z.boolean().optional().default(true),
  cabinets: z
    .array(
      z.object({
        divisionId: z.string().min(1),
        name: z.string().trim().min(2).max(100).optional(),
        hasMembers: z.boolean().default(true),
        memberQuota: z.number().int().min(1).max(500).nullable().optional(),
      })
    )
    .optional(),
});

export const updatePeriodSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama periode minimal 2 karakter")
    .max(100, "Nama periode maksimal 100 karakter")
    .optional(),
  description: z.string().trim().max(500).nullable().optional(),
  isSubmissionLocked: z.boolean().optional(),
});

export const setPeriodLeaderSchema = z.object({
  idSantri: z.string().trim().min(1).nullable(),
});

export const createPeriodCabinetSchema = z
  .object({
    divisionId: z.string().trim().min(1).optional(),
    newDivision: z
      .object({
        name: z.string().trim().min(2, "Nama kabinet minimal 2 karakter"),
        description: z.string().trim().optional(),
        phoneNumber: z
          .string()
          .trim()
          .regex(/^[0-9+()\s-]*$/, "Format nomor telepon tidak valid")
          .optional(),
      })
      .optional(),
    name: z.string().trim().min(2).max(100).optional(),
    hasMembers: z.boolean().default(true),
    memberQuota: z.number().int().min(1).max(500).nullable().optional(),
    order: z.number().int().min(0).optional(),
  })
  .refine((val) => Boolean(val.divisionId || val.newDivision), {
    message: "Pilih departemen/kabinet yang ada atau buat baru",
  });

export const updatePeriodCabinetSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  hasMembers: z.boolean().optional(),
  memberQuota: z.number().int().min(1).max(500).nullable().optional(),
  order: z.number().int().min(0).optional(),
  headIdSantri: z.string().trim().min(1).nullable().optional(),
});

export const submitCandidateSchema = z.object({
  periodId: z.string().trim().min(1).optional(),
  cabinetId: z.string().trim().min(1).optional(),
  idSantri: z.string().trim().min(1, "Santri wajib dipilih"),
  proposalNote: z.string().trim().max(500).optional(),
  directApprove: z.boolean().optional().default(false),
});

export const consolidationDecisionSchema = z.object({
  status: z.enum([
    CandidateStatus.PENDING,
    CandidateStatus.APPROVED,
    CandidateStatus.REJECTED,
  ]),
  decisionReason: z.string().trim().max(500).nullable().optional(),
  reassignFromExisting: z.boolean().optional().default(false),
});

export const bulkApproveCabinetSchema = z.object({
  cabinetId: z.string().trim().min(1).optional(),
  candidateIds: z.array(z.string().min(1)).optional(),
  decisionReason: z.string().trim().max(500).optional(),
});

export const ratifyPeriodSchema = z.object({
  ratificationNote: z.string().trim().max(500).optional(),
});

export const midtermJoinSchema = z.object({
  positionType: z.enum([
    OfficerPositionType.KETUA_PONDOK,
    OfficerPositionType.KETUA_KABINET,
    OfficerPositionType.ANGGOTA,
  ]),
  cabinetId: z.string().trim().min(1).optional(),
  idSantri: z.string().trim().min(1, "Santri wajib dipilih"),
  entryNote: z.string().trim().max(500).optional(),
  replaceReason: z.string().trim().max(500).optional(),
});

export const midtermExitSchema = z.object({
  positionType: z.enum([
    OfficerPositionType.KETUA_PONDOK,
    OfficerPositionType.KETUA_KABINET,
    OfficerPositionType.ANGGOTA,
  ]),
  cabinetId: z.string().trim().min(1).optional(),
  candidateId: z.string().trim().min(1).optional(),
  exitReason: z
    .string()
    .trim()
    .min(2, "Alasan keluar wajib diisi (minimal 2 karakter)")
    .max(500),
});

export const transferMemberSchema = z.object({
  candidateId: z.string().trim().min(1, "Kandidat/anggota wajib dipilih"),
  targetCabinetId: z.string().trim().min(1, "Kabinet tujuan wajib dipilih"),
  reason: z.string().trim().max(500).optional(),
  approveInTarget: z.boolean().optional().default(true),
});

export const updateLegacyOfficerSchema = z.object({
  nama: z.string().trim().min(2, "Nama minimal 2 karakter").max(200).optional(),
  oldUnit: z.string().trim().max(150).nullable().optional(),
  alamat: z.string().trim().max(500).nullable().optional(),
  followUpStatus: z
    .enum([
      LegacyOfficerFollowUpStatus.BELUM_DITENTUKAN,
      LegacyOfficerFollowUpStatus.LANJUT,
      LegacyOfficerFollowUpStatus.BOYONG,
      LegacyOfficerFollowUpStatus.TIDAK_LANJUT,
    ])
    .optional(),
  followUpNote: z.string().trim().max(500).nullable().optional(),
});

export const nominateLegacyOfficerSchema = z.object({
  cabinetId: z.string().trim().min(1).optional(),
  proposalNote: z.string().trim().max(500).optional(),
  directApprove: z.boolean().optional().default(false),
});

export type UpdateLegacyOfficerInput = z.input<
  typeof updateLegacyOfficerSchema
>;
export type NominateLegacyOfficerInput = z.input<
  typeof nominateLegacyOfficerSchema
>;

export type CreatePeriodInput = z.input<typeof createPeriodSchema>;
export type UpdatePeriodInput = z.input<typeof updatePeriodSchema>;
export type SetPeriodLeaderInput = z.input<typeof setPeriodLeaderSchema>;
export type CreatePeriodCabinetInput = z.input<
  typeof createPeriodCabinetSchema
>;
export type UpdatePeriodCabinetInput = z.input<
  typeof updatePeriodCabinetSchema
>;
export type SubmitCandidateInput = z.input<typeof submitCandidateSchema>;
export type ConsolidationDecisionInput = z.input<
  typeof consolidationDecisionSchema
>;
export type BulkApproveCabinetInput = z.input<typeof bulkApproveCabinetSchema>;
export type RatifyPeriodInput = z.input<typeof ratifyPeriodSchema>;
export type MidtermJoinInput = z.input<typeof midtermJoinSchema>;
export type MidtermExitInput = z.input<typeof midtermExitSchema>;
export type TransferMemberInput = z.input<typeof transferMemberSchema>;
