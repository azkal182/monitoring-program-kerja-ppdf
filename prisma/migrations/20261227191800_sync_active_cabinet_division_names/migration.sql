-- One-time sync: align parent Division names with active PeriodCabinet names (only when no unique name conflict exists)
UPDATE "Division" d
SET "name" = pc."name",
    "updatedAt" = NOW()
FROM "PeriodCabinet" pc
INNER JOIN "ManagementPeriod" mp ON mp."id" = pc."periodId"
WHERE pc."divisionId" = d."id"
  AND mp."isActive" = true
  AND d."name" <> pc."name"
  AND NOT EXISTS (
    SELECT 1
    FROM "Division" d2
    WHERE d2."name" = pc."name"
      AND d2."id" <> d."id"
  );

-- Keep active officer history cabinetName aligned with active PeriodCabinet names
UPDATE "PeriodOfficerHistory" poh
SET "cabinetName" = pc."name",
    "updatedAt" = NOW()
FROM "PeriodCabinet" pc
INNER JOIN "ManagementPeriod" mp ON mp."id" = pc."periodId"
WHERE poh."cabinetId" = pc."id"
  AND mp."isActive" = true
  AND poh."isActive" = true
  AND COALESCE(poh."cabinetName", '') <> pc."name";
