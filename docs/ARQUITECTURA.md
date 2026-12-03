# Arquitectura técnica — FYT

> Documento de planificación (sección 31, puntos 1, 3, 4, 7 y 9 de la definición).
> Referencia funcional: [`DEFINICION_PRODUCTO.md`](DEFINICION_PRODUCTO.md). Decisiones y alternativas: [`DECISIONES.md`](DECISIONES.md).

## 1. Análisis del producto (resumen)

FYT es un sistema de gestión para gimnasios tradicionales (musculación) que se vende como SaaS a muchos gimnasios.
Tiene **tres tipos de usuario** con experiencias separadas:

| Usuario | Experiencia | Dónde |
|---|---|---|
| Propietario del software | Administración central de la plataforma (gimnasios clientes, estado de cuentas) | `/plataforma` |
| Personal del gimnasio (dueño, administrador, recepción, entrenadores, administrativos) | Panel administrativo responsive | `/admin` |
| Socio | Portal mobile-first | `/socio` |

El corazón del negocio es la **cadena socio → membresía → cargo → pago → cuenta corriente → acceso**. Casi todos los demás módulos
(dashboard, alertas, informes, asistente, comunicación) **leen** de esa cadena; por eso se construye primero y con más tests.

## 2. Stack

| Capa | Elección | Motivo |
|---|---|---|
| Lenguaje | TypeScript estricto | Tipado de punta a punta (BD → servidor → UI). |
| Framework | Next.js 16 (App Router, Server Components, Server Actions) | Un solo proyecto para backend y las dos PWA; render en servidor = los datos sensibles nunca viajan de más al navegador. |
| Base de datos | PostgreSQL 17 | Relacional, transaccional (pagos y caja), claves foráneas compuestas para aislamiento. |
| ORM | Prisma 7 (driver adapter `pg`) | Esquema declarativo, migraciones versionadas, tipos generados, extensiones de consulta para el filtro de tenant. |
| Estilos | Tailwind CSS 4 | Rápido, consistente, fácil de tematizar con variables CSS (marca por gimnasio). |
| Validación | Zod | Toda entrada del usuario se valida en el servidor. |
| Auth | Propia: sesiones en BD + cookie `httpOnly` | Ver §5. Sin dependencia de proveedor externo. |
| Gráficos | Recharts | Dashboard e informes. |
| QR | `qrcode` (generar) + `BarcodeDetector`/`jsQR` (leer con cámara) | Sin servicios externos. |
| Tests | Vitest contra PostgreSQL real | El aislamiento y los pagos se prueban contra la BD de verdad, no con mocks. |
| Entorno local | Docker (PostgreSQL) | Un comando levanta la BD; ver `RESUMEN.md`. |

## 3. Estructura del código

```
prisma/                 esquema, migraciones y seed
src/
  app/                  rutas (Next.js App Router)
    (auth)/             login, activar cuenta, recuperar clave, elegir gimnasio
    admin/              panel administrativo (personal del gimnasio)
    socio/              portal del socio (mobile-first)
    plataforma/         administración central (dueño del software)
    api/                route handlers (archivos protegidos, QR, exportaciones, manifest)
  config/brand.ts       ÚNICO lugar con nombre, logo y colores del producto
  server/               lógica de negocio (solo servidor)
    db/                 cliente Prisma y cliente con alcance de tenant
    auth/               sesiones, contraseñas, contexto, permisos
    modules/<módulo>/   servicios por módulo (members, billing, access, cash, ...)
    audit.ts            registro de auditoría
  components/           componentes de UI reutilizables
  lib/                  utilidades puras (fechas, dinero, formato) — sin acceso a BD
tests/                  tests de integración (aislamiento, permisos, pagos, acceso)
```

Regla: **las páginas y server actions no hablan con Prisma directamente**: llaman a servicios de `src/server/modules`,
que reciben un contexto (`TenantContext`) y usan el cliente con alcance de tenant.

## 4. Multitenancy

Modelo elegido: **base de datos compartida, esquema compartido, columna `tenantId` en todas las tablas del gimnasio**.
Es el modelo estándar para SaaS de este tamaño: barato de operar, migraciones únicas, escala a miles de gimnasios.

El aislamiento se garantiza en **tres capas independientes** (no alcanza con ocultar en el frontend):

1. **Contexto del servidor.** El `tenantId` nunca viene del formulario ni de la URL: sale de la sesión autenticada
   (`requireStaff()` / `requireMember()`), que además verifica que el usuario siga habilitado en ese gimnasio y que el gimnasio esté activo.
2. **Cliente Prisma con alcance de tenant** (`tenantDb(tenantId)`). Es una extensión de Prisma que, para todo modelo con `tenantId`:
   - agrega `tenantId` al `where` de toda lectura, actualización, borrado, conteo y agregación;
   - fuerza `tenantId` en toda creación y **rechaza** datos que intenten escribir otro `tenantId`;
   - rechaza escrituras anidadas (`create`/`connect` dentro de `data`) sobre modelos de tenant, para que nada se escape del filtro.
   El cliente "crudo" (sin filtro) solo se usa en autenticación, administración central y seed, y está aislado en `src/server/db/raw.ts`.
3. **Claves foráneas compuestas en la base de datos.** Cada tabla de tenant tiene `UNIQUE (tenantId, id)` y toda relación entre
   tablas de tenant referencia `(tenantId, xId) → (tenantId, id)`. Así **PostgreSQL rechaza** que un pago de un gimnasio
   apunte a un socio de otro, aunque hubiera un bug en el código.

Los tests de `tests/tenant-isolation.test.ts` verifican cada capa con dos gimnasios.

Archivos (fotos, documentos): se guardan con ruta que incluye el `tenantId` y **solo se sirven** a través de
`/api/files/[id]`, que valida sesión, tenant y permiso. Nunca son públicos.

**Sucursales (segunda etapa):** el diseño deja lugar a una entidad `Branch` dentro del tenant; las tablas operativas
(caja, accesos) recibirían `branchId` opcional sin tocar el aislamiento entre gimnasios.

## 5. Autenticación y sesiones

- Identidad global `User` (email único) con contraseña `bcrypt`. Una misma persona puede ser empleado de un gimnasio
  y socio de otro: los vínculos son `Employee.userId` y `Member.userId`.
- Al iniciar sesión se crea una `Session` (token aleatorio de 256 bits; en la BD se guarda solo su hash SHA-256) con el
  **contexto activo**: `STAFF` + tenant, `MEMBER` + tenant, o `PLATFORM`. Si la persona tiene varios contextos, elige.
- Cookie `httpOnly`, `secure` en producción, `sameSite=lax`. Expiración deslizante (30 días socio, 12 h personal).
- **No hay registro público.** Los socios y empleados reciben una invitación por email (token de un solo uso, 7 días)
  para definir su contraseña. Mientras no haya servidor de email configurado, el link se muestra al administrador para copiarlo.
- Recuperación de contraseña con el mismo mecanismo de tokens.
- Protección básica contra fuerza bruta: límite de intentos por email/IP.
- `proxy.ts` (ex-middleware) solo hace la redirección optimista si no hay cookie; la verificación real se hace en el servidor.

## 6. Roles y permisos

- Permisos atómicos (`members.manage`, `payments.collect`, `finance.view`, …) definidos en código (`src/server/auth/permissions.ts`).
- Cada gimnasio tiene **roles** (`Role`) con una lista de permisos. Se crean 5 roles iniciales (Dueño, Administrador,
  Recepcionista, Entrenador, Administrativo); el dueño puede editarlos o crear otros. El rol **Dueño** siempre tiene todo y no se puede quitar al último dueño.
- Cada server action declara el permiso que necesita (`requireStaff("payments.collect")`). La UI oculta lo que no se puede usar,
  pero la verificación que vale es la del servidor.
- Permisos de módulos opcionales: si el módulo está apagado, sus permisos no aplican y su navegación no aparece.

## 7. Módulos opcionales y configuración por gimnasio

- `TenantSettings` guarda la configuración tipada: marca, contacto, reglas de acceso, capacidad, tolerancias, zona horaria, etc.
- `Tenant.enabledModules` es la lista de módulos opcionales activos. Un registro único (`src/config/modules.ts`) define
  cada módulo: clave, nombre, ítems de navegación y permisos asociados. La navegación se arma a partir de ese registro,
  así un módulo apagado **no aparece** y sus rutas devuelven 404.
- **Funcionalidades futuras**: no existen en el código de los gimnasios. Se documentan solo en `PLAN_FASES.md`.
  El panel de plataforma puede activar/desactivar módulos por gimnasio (por ejemplo, según el plan contratado).

## 8. Las dos experiencias PWA

Una sola aplicación Next.js, **dos manifiestos y dos layouts**:

| | Panel administrativo (`/admin`) | Portal del socio (`/socio`) |
|---|---|---|
| Manifest | `/admin/manifest.webmanifest`, `start_url=/admin`, `display=standalone` | `/socio/manifest.webmanifest`, `start_url=/socio`, `scope=/socio` |
| Desktop | Menú lateral fijo, tablas, gráficos | Columna central de ~430 px, fondo neutro alrededor: se ve como app de celular |
| Tablet | Menú lateral colapsable | Igual que desktop |
| Celular | Barra superior + menú deslizable, tablas convertidas en tarjetas, acciones principales al alcance del pulgar | Barra de navegación inferior (Inicio, QR, Rutina, Pagos, Más) |
| Datos | Server Components; nada se cachea en el cliente fuera de la sesión | Ídem; el QR personal se puede mostrar sin conexión (se cachea en el dispositivo) |

Service worker propio (sin dependencias) con estrategia *network-first* para páginas y *cache-first* para estáticos,
más una página offline. Las fotos y datos personales **no** se cachean en el service worker.

**Marca:** el producto (FYT) se define en `src/config/brand.ts`. Cada gimnasio sobreescribe nombre, logo y colores
desde Configuración; los colores se inyectan como variables CSS en el layout del gimnasio, así la personalización de uno
nunca afecta a otro.

## 9. Auditoría, historial y borrado

- `AuditLog`: usuario, gimnasio, acción, entidad, id, **valor anterior y nuevo** (JSON), fecha e IP. Se registra en el
  mismo servicio que hace la operación, dentro de la misma transacción cuando hay dinero en juego.
- **No se borra historial**: socios se dan de baja (estado), pagos y cargos se **anulan** con motivo (quedan visibles), rutinas
  se archivan, fotos anteriores se conservan.
- Las operaciones de dinero (pagos, caja, gastos) usan transacciones y numeración correlativa por gimnasio para recibos.

## 10. Copias de seguridad y recuperación

- Producción: PostgreSQL gestionado con backups automáticos diarios + PITR (recomendado: Neon, Supabase, RDS o similar),
  y almacenamiento de archivos en un servicio tipo S3 con versionado. La capa `src/server/storage` ya abstrae el almacenamiento
  (hoy disco local) para cambiarlo sin tocar los módulos.
- Local/servidor propio: script `npm run backup` con `pg_dump` (ver `RESUMEN.md`).

## 11. Riesgos y decisiones pendientes (resumen)

Ver detalle en [`PLAN_FASES.md`](PLAN_FASES.md#riesgos) y decisiones a confirmar en [`DECISIONES.md`](DECISIONES.md).

- **Fuga de datos entre gimnasios** → tres capas + tests automáticos (mitigado).
- **Inconsistencias de dinero** → modelo de cargos/pagos/imputaciones con transacciones, sin edición destructiva (mitigado).
- **Emails**: hace falta elegir proveedor (Resend, SES, SMTP). Hoy hay una interfaz con implementación de consola.
- **Datos personales (Ley 25.326 en Argentina)**: términos y privacidad aceptados, acceso controlado a fotos; revisar con un abogado antes de vender.
- **Cámara en recepción**: depende de HTTPS y del navegador; hay alternativa con lector USB (teclado) y búsqueda manual.
