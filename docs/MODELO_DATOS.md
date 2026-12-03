# Modelo de datos — FYT

> Sección 31, puntos 2 y 6. El esquema real y vigente está en [`prisma/schema.prisma`](../prisma/schema.prisma);
> este documento explica el porqué y las relaciones. Las entidades de etapas siguientes figuran al final (todavía no están en el esquema).

## Convenciones

- **Ids**: `cuid` (texto), no secuenciales ni adivinables.
- **Tenant**: toda tabla de un gimnasio tiene `tenantId`, `UNIQUE (tenantId, id)` y relaciones compuestas `(tenantId, xId) → (tenantId, id)`.
- **Dinero**: `DECIMAL(14,2)`. Nunca `float`.
- **Fechas de calendario** (vencimientos, inicio de membresía): tipo `DATE`. Momentos (pagos, accesos): `TIMESTAMP` en UTC;
  la zona horaria del gimnasio (`TenantSettings.timezone`) se usa para "hoy", reportes diarios y horarios pico.
- **Sin borrado físico** de información histórica: estados (`INACTIVE`, `VOIDED`, `ARCHIVED`, `CANCELLED`) con motivo, fecha y usuario.
- **Numeración correlativa por gimnasio** (`TenantCounter`): número de socio, número de recibo.

## Diagrama general (MVP)

```mermaid
erDiagram
  Tenant ||--|| TenantSettings : configura
  Tenant ||--o{ Role : define
  Tenant ||--o{ Employee : emplea
  User ||--o{ Employee : "es (personal)"
  User ||--o{ Member : "es (socio en portal)"
  Role ||--o{ Employee : asigna
  Tenant ||--o{ Member : tiene
  Member ||--o{ MemberPhoto : "historial de fotos"
  Member ||--o{ MemberStatusChange : "bajas / reactivaciones"
  Plan ||--o{ Membership : "se contrata en"
  Member ||--o{ Membership : contrata
  Membership ||--o{ MembershipFreeze : congela
  Membership ||--o{ Charge : genera
  Member ||--o{ Charge : debe
  Member ||--o{ Payment : paga
  Payment ||--o{ PaymentAllocation : "se imputa en"
  Charge ||--o{ PaymentAllocation : "se cancela con"
  PaymentMethod ||--o{ Payment : medio
  CashSession ||--o{ CashMovement : registra
  Payment ||--o{ CashMovement : "ingresa a caja"
  Expense ||--o{ CashMovement : "egresa de caja"
  ExpenseCategory ||--o{ Expense : clasifica
  Member ||--o{ AccessLog : ingresa
  Member ||--o{ Routine : recibe
  Employee ||--o{ Routine : "arma (entrenador)"
  Routine ||--o{ RoutineDay : "día"
  RoutineDay ||--o{ RoutineItem : ejercicio
  Exercise ||--o{ RoutineItem : "biblioteca"
  Member ||--o{ Notification : recibe
  Tenant ||--o{ AuditLog : audita
```

## Entidades del MVP

### Plataforma (globales)

| Entidad | Para qué | Notas |
|---|---|---|
| `Tenant` | Gimnasio cliente | `slug` único, `status` (ACTIVE/SUSPENDED), `enabledModules` (módulos opcionales activos). |
| `User` | Identidad de una persona (email + contraseña) | Global. Puede ser empleado de un gimnasio y socio de otro. `isPlatformAdmin` = dueño del software. |
| `Session` | Sesión iniciada | Guarda el **hash** del token y el contexto activo (STAFF/MEMBER/PLATFORM + tenant). |
| `AuthToken` | Invitaciones y recuperación de clave | Un solo uso, vencen, se guardan hasheados. |
| `LoginAttempt` | Límite de intentos | Protección contra fuerza bruta. |

### Configuración del gimnasio

| Entidad | Para qué |
|---|---|
| `TenantSettings` | Identidad visual (nombre, logo, colores), contacto y WhatsApp, horarios, zona horaria, reglas de acceso (qué pasa con deuda / vencida), días de "próximo a vencer", capacidad, reglas de congelamiento y pruebas, visibilidad de la foto en el portal, días para considerar inactivo. |
| `TenantCounter` | Correlativos por gimnasio (`member`, `receipt`). |
| `Role` | Rol con lista de permisos. `isOwner` = rol Dueño (siempre todos los permisos). |
| `Employee` | Empleado. Si tiene `userId` + `roleId` puede entrar al panel; si no, existe solo para RR.HH./entrenadores. |

### Socios

| Entidad | Para qué | Reglas |
|---|---|---|
| `Member` | Ficha del socio | DNI único por gimnasio. `number` correlativo. `qrToken` aleatorio: es la clave de la credencial impresa y entra en la firma del QR dinámico, así que regenerarlo invalida todo. `lastQrWindow`: última ventana de QR dinámico aceptada (anti-reutilización). `status` ACTIVE/INACTIVE: **nunca se borra**. `userId`/`portalStatus` para el portal. |
| `MemberPhoto` | Historial de fotos | `Member.photoId` apunta a la actual; las anteriores quedan. |
| `StoredFile` | Archivo guardado | Fotos y documentos. Se sirven solo por `/api/files/[id]` con control de acceso. |
| `MemberStatusChange` | Historial de bajas y reactivaciones | Con motivo y usuario. |

### Planes, membresías y cuenta corriente

| Entidad | Para qué | Reglas |
|---|---|---|
| `Plan` | Plan configurable | Precio, duración (días/semanas/meses), tolerancia de pago (`graceDays`; null = la general del gimnasio), recargo por mora, condiciones, `isTrial`. |
| `Membership` | Período contratado por un socio | Guarda el **precio del momento** (si el plan cambia de precio, no altera lo ya contratado). Renovar = nueva membresía que empieza al día siguiente del vencimiento anterior. |
| `MembershipFreeze` | Congelamiento | Suma días al vencimiento; queda el registro con motivo. |
| `Charge` | Cargo en cuenta corriente | Cuota, venta, recargo, invitado u otro. `paidAmount` y `status` (PENDING/PARTIAL/PAID/VOIDED) se recalculan desde las imputaciones. |
| `Payment` | Pago recibido | Número de recibo correlativo. Se anula (no se borra). |
| `PaymentAllocation` | Qué parte de cada pago cancela qué cargo | Imputación automática al cargo más antiguo (FIFO). Un pago de más queda como **saldo a favor** y se imputa solo al próximo cargo. |
| `PaymentMethod` | Medios de pago del gimnasio | `isCash` define si afecta el efectivo esperado de la caja. |

**Fórmulas** (una sola fuente de verdad, sin duplicar):

- Saldo del socio = Σ `Charge.amount` (no anulados) − Σ `Payment.amount` (válidos). Positivo = debe; negativo = a favor.
- Deuda vencida = Σ (`amount − paidAmount`) de cargos con `dueDate` < hoy.
- Estado de membresía (al día / próximo a vencer / vencida / congelada) se **calcula** desde las fechas, no se guarda.

### Acceso

| Entidad | Para qué |
|---|---|
| `AccessLog` | Cada intento de ingreso: socio, fecha/hora, método (QR/búsqueda/manual), resultado (ALLOWED/WARNED/DENIED) y motivo. Si el seguimiento de salidas está activo, `checkOutAt`. Correcciones con usuario y fecha. Las asistencias = registros ALLOWED + WARNED. |

### Caja y gastos

| Entidad | Para qué |
|---|---|
| `CashSession` | Apertura y cierre de caja: monto inicial, esperado, contado, diferencia, quién y cuándo. Una caja abierta por gimnasio a la vez. |
| `CashMovement` | Ingresos (cobros), egresos (gastos), retiros y depósitos. Enlaza el pago o gasto de origen. |
| `ExpenseCategory` / `Expense` | Gastos clasificados (Alquiler, Servicios, Sueldos, Mantenimiento, Equipamiento, Otros, editables). Si se pagan con efectivo de caja, generan el egreso de caja. |

### Rutinas

| Entidad | Para qué |
|---|---|
| `Exercise` | Biblioteca de ejercicios del gimnasio (se precarga y es editable). |
| `Routine` | Rutina asignada a un socio (o plantilla). Al reemplazarla, la anterior queda `ARCHIVED` = historial. Objetivo, observaciones y progresión. |
| `RoutineDay` / `RoutineItem` | Días y ejercicios con series, repeticiones, peso, descanso y observaciones. |

### Comunicación y auditoría

| Entidad | Para qué |
|---|---|
| `Notification` | Avisos internos del portal del socio (bienvenida, pagos, vencimientos, comunicados). |
| `AuditLog` | Quién hizo qué, cuándo, con valor anterior y nuevo. |

## Entidades de etapas siguientes (planificadas, aún no en el esquema)

Se agregan con migraciones nuevas, siguiendo las mismas convenciones:

| Módulo | Entidades |
|---|---|
| Inventario y ventas | `ProductCategory`, `Product` (precio, stock, mínimo), `StockMovement`, `Sale`, `SaleItem` → genera `Payment` o `Charge` (tipo SALE) en la cuenta corriente. |
| Proveedores y compras | `Supplier`, `SupplierContact`, `Purchase`, `PurchaseItem` (suma stock), `SupplierInvoice` (cuentas por pagar, vencimientos), pagos a proveedor → `Expense`. |
| Equipamiento | `Equipment`, `MaintenanceRecord` (preventivo/correctivo, costo → `Expense`), próxima fecha de mantenimiento. |
| Recursos humanos | `EmployeeAbsence` (ausencias, vacaciones, licencias), `EmployeeShift`/horas, `EmployeePayment` (→ `Expense` categoría Sueldos), documentos del legajo. |
| Documentación | `DocumentType` (qué pide el gimnasio, si vence), `MemberDocument` (→ `StoredFile`, vencimiento). |
| CRM | `Lead` (origen, plan de interés, estado, próximo contacto), `LeadActivity`, recordatorios → `Task`. Conversión a `Member`. |
| Invitados | `Guest`, `GuestVisit` (socio que invita, costo → `Charge` tipo GUEST). |
| Comunicación | `MessageTemplate`, `Campaign` (segmento, canal, programación), `MessageDelivery` (historial), `AutomationRule`. |
| Encuestas | `Survey`, `SurveyQuestion`, `SurveyResponse`, `SurveyAnswer`. |
| Incidentes | `Incident` (tipo, descripción, involucrados, responsable), acceso con permiso propio. |
| Calendario | `CalendarEvent` (feriado, cierre, mantenimiento, reunión, evento, recordatorio). Los vencimientos y pagos a proveedores se **leen** de sus módulos, no se duplican. |
| Alertas | `AlertRule` (configuración por gimnasio). Las alertas se calculan desde los datos; solo se guarda si fueron vistas/descartadas (`AlertDismissal`). |
| Evolución física | `BodyMeasurement` (peso, medidas, fecha, quién). |
| Sucursales (2.ª etapa) | `Branch`; `branchId` opcional en `CashSession`, `AccessLog`, `Employee`, `Equipment`. |

## Cambios de la ronda 1 de revisión (migración `20261204030000_revision_decisiones_1`)

| Modelo | Cambio |
|---|---|
| `TenantSettings` | `debtBlockAfterDays` (días de deuda tolerados, 10), `frozenAccessPolicy` (DENY), `defaultGraceDays` (0), `autoLateFee` (false), `qrBiometricRequired` (true), `printedCredentialEnabled` (false), `lastJobsRunAt`. Se quitó `debtAccessPolicy`. |
| `Plan` | `graceDays` opcional; se quitó `debtAccessPolicy`. |
| `Charge` | `lateFeeOfChargeId`: el recargo apunta a la cuota que lo originó. Único por gimnasio: como máximo un recargo por cuota. |
| `Member` | `lastQrWindow`. |
| `WebAuthnCredential` (global) | Llaves de acceso (huella / Face ID) de cada usuario: `credentialId`, clave pública, contador, transportes. |
| `Session` | `webauthnChallenge`, `webauthnChallengeAt`: desafío WebAuthn en curso (un solo uso, 5 minutos). |
