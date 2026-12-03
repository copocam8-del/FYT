-- Revisión de decisiones de negocio — ronda 1 (docs/REVISION_DECISIONES_1.md)
-- N1: la regla de deuda pasa a ser "días de deuda tolerados" (se eliminan las políticas por gimnasio y por plan).
-- N2: la tolerancia del plan es opcional (null = la del gimnasio).
-- N3: recargo automático opcional, como máximo uno por cuota (lateFeeOfChargeId único).
-- N7: política para membresías congeladas.  N14: QR dinámico, huella/Face ID y credencial impresa opcional.

-- AlterTable
ALTER TABLE "Charge" ADD COLUMN     "lateFeeOfChargeId" TEXT;

-- AlterTable
ALTER TABLE "Member" ADD COLUMN     "lastQrWindow" INTEGER;

-- AlterTable
ALTER TABLE "Plan" DROP COLUMN "debtAccessPolicy",
ALTER COLUMN "graceDays" DROP NOT NULL,
ALTER COLUMN "graceDays" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "webauthnChallenge" TEXT,
ADD COLUMN     "webauthnChallengeAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "TenantSettings" DROP COLUMN "debtAccessPolicy",
ADD COLUMN     "autoLateFee" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "debtBlockAfterDays" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "defaultGraceDays" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "frozenAccessPolicy" "DebtAccessPolicy" NOT NULL DEFAULT 'DENY',
ADD COLUMN     "lastJobsRunAt" TIMESTAMP(3),
ADD COLUMN     "printedCredentialEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "qrBiometricRequired" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "WebAuthnCredential" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "credentialId" TEXT NOT NULL,
    "publicKey" BYTEA NOT NULL,
    "counter" INTEGER NOT NULL DEFAULT 0,
    "transports" TEXT[],
    "deviceName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),

    CONSTRAINT "WebAuthnCredential_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WebAuthnCredential_credentialId_key" ON "WebAuthnCredential"("credentialId");

-- CreateIndex
CREATE INDEX "WebAuthnCredential_userId_idx" ON "WebAuthnCredential"("userId");

-- Vincula los recargos existentes con la cuota que los originó (uno por membresía, el no anulado).
UPDATE "Charge" lf SET "lateFeeOfChargeId" = (
  SELECT c.id FROM "Charge" c
  WHERE c."tenantId" = lf."tenantId" AND c."membershipId" = lf."membershipId" AND c.type = 'MEMBERSHIP'
  ORDER BY c."createdAt" ASC LIMIT 1
)
WHERE lf.type = 'LATE_FEE' AND lf.status <> 'VOIDED' AND lf."membershipId" IS NOT NULL;

-- N9: el rol Dueño recibe el nuevo permiso de totales financieros.
UPDATE "Role" SET permissions = array_append(permissions, 'finance.totals')
WHERE "isOwner" = true AND NOT ('finance.totals' = ANY(permissions));

-- CreateIndex
CREATE UNIQUE INDEX "Charge_tenantId_lateFeeOfChargeId_key" ON "Charge"("tenantId", "lateFeeOfChargeId");

-- AddForeignKey
ALTER TABLE "WebAuthnCredential" ADD CONSTRAINT "WebAuthnCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_tenantId_lateFeeOfChargeId_fkey" FOREIGN KEY ("tenantId", "lateFeeOfChargeId") REFERENCES "Charge"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

