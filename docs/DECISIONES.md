# Registro de decisiones — FYT

Cada decisión importante con su motivo y alternativas. Las de **negocio** marcadas **[REVISAR]** son las que el dueño del producto tiene que confirmar o cambiar; las **[CONFIRMADA]** ya las revisó (ronda 1: [`REVISION_DECISIONES_1.md`](REVISION_DECISIONES_1.md)).

---

## Técnicas

### T1. Stack: Next.js 16 + PostgreSQL + Prisma 7 + Tailwind 4
- **Por qué:** el sugerido en `CLAUDE.md`; un solo proyecto TypeScript para backend y las dos PWA; Server Components evitan exponer datos de más.
- **Alternativas:** backend separado (NestJS) + SPA — más piezas para mantener sin beneficio en esta etapa.

### T2. Multitenancy: base compartida + `tenantId` + claves foráneas compuestas + cliente Prisma con filtro obligatorio
- **Por qué:** aislamiento real en el backend en tres capas (sesión → cliente filtrado → restricciones de PostgreSQL). Las claves compuestas `(tenantId, id)` hacen que la base de datos rechace cualquier cruce aunque el código tenga un error.
- **Alternativas:** una base por gimnasio (aislamiento máximo pero migraciones y costos multiplicados); Row Level Security de PostgreSQL (se puede sumar más adelante como cuarta capa; con Prisma obliga a abrir una transacción por consulta).

### T3. Autenticación propia (sesiones en base de datos)
- **Por qué:** tres tipos de usuario con contextos distintos (plataforma, personal, socio) y una persona puede estar en varios gimnasios. Una sesión en BD permite revocar al instante (por ejemplo, al suspender un gimnasio o dar de baja a un empleado). Sin costos ni dependencia de terceros.
- **Alternativas:** Auth.js/NextAuth (pensado para OAuth, poco ajuste a multi-contexto), Clerk/Auth0 (costo por usuario activo; con miles de socios se encarece).

### T4. Identidad global `User` separada de `Employee` y `Member`
- **Por qué:** la misma persona puede ser socia de un gimnasio y empleada de otro (o de dos gimnasios) con un solo email y contraseña. Si tiene más de un acceso, elige con cuál entrar.

### T5. Dinero en `DECIMAL(14,2)` y modelo cargos / pagos / imputaciones
- **Por qué:** permite pagos parciales, deudas que combinan cuota + productos (ej. de la sección 13), saldo a favor, anulaciones sin borrar nada y recibos correlativos. El saldo es siempre una cuenta, nunca un número editado a mano.
- **Alternativas:** un "saldo" guardado en la ficha del socio — más simple pero se desincroniza y no deja trazabilidad.

### T6. Imputación automática FIFO
- Un pago cancela primero los cargos más antiguos. Si sobra, queda como saldo a favor y se aplica solo al siguiente cargo.

### T7. Archivos privados servidos por la aplicación
- Fotos y documentos se guardan fuera de `/public` y se entregan por `/api/files/[id]` validando sesión, gimnasio y permiso. Hoy en disco local (`/uploads`); la capa de almacenamiento está abstraída para pasar a S3/R2 en producción.

### T8. Service worker propio en lugar de una librería PWA
- **Por qué:** las librerías PWA para Next.js suelen ir atrasadas respecto de la versión de Next; el SW necesario es chico (cache de estáticos + página offline). No se cachean datos personales.

### T9. Fechas de calendario como `DATE` y zona horaria por gimnasio
- Vencimientos y altas no "saltan" de día por husos horarios. "Hoy" se calcula con `TenantSettings.timezone` (por defecto `America/Argentina/Buenos_Aires`).

### T10. Escritura con claves foráneas (sin escrituras anidadas) en el código del gimnasio
- El cliente de tenant rechaza `create`/`connect` anidados para que ninguna escritura escape al filtro. Es un poco más verboso pero mucho más seguro.

### T11. Lectura de QR: `BarcodeDetector` nativo con alternativa `jsQR`, y soporte de lector USB
- Los lectores USB funcionan como teclado: la pantalla de acceso mantiene un campo con foco que recibe el código y Enter.

### T12. `cacheComponents` desactivado (render por request)
- **Por qué:** todas las pantallas del panel y del portal dependen de la sesión y de datos que cambian a cada momento (pagos, accesos). No hay contenido estático para prerenderizar, y Cache Components obliga a envolver toda lectura de sesión en `<Suspense>`. Desactivarlo simplifica y evita errores.
- **Migración futura:** Next anuncia que en la próxima versión mayor será obligatorio. El cambio será agregar límites `<Suspense>` en los layouts (`admin`, `socio`, `plataforma`); los servicios no cambian.

### T13. Server Actions como API interna
- Formularios con Server Actions (`useActionState`) que llaman a los servicios de `src/server/modules`. Cada acción valida sesión y permiso en el servidor. Las acciones aceptan hasta 6 MB para subir fotos.

### T14. Consultas SQL crudas solo para agregaciones, siempre con `"tenantId"` explícito
- **Por qué:** las series diarias y la distribución horaria del dashboard y de asistencias se agrupan por día y por hora en la zona horaria del gimnasio, algo que Prisma no hace bien. El cliente con filtro de tenant no puede inyectar el filtro en SQL crudo, así que cada consulta lo incluye a mano y hay un test (`tests/dashboard.test.ts`) que verifica que no se mezclan datos.
- **Regla:** no usar SQL crudo para nada que no sea lectura agregada.

### T15. Exportaciones en CSV compatible con Excel
- **Por qué:** CSV con `;` y BOM UTF-8 abre directo en Excel en español (acentos y decimales con coma) sin sumar una librería pesada de `.xlsx`.
- **Alternativa:** generar `.xlsx` real (librería `exceljs`) si algún cliente lo necesita.

### T16. Recibos y credenciales imprimibles desde el navegador (HTML + `window.print`)
- **Por qué:** "Imprimir / Guardar como PDF" funciona en cualquier dispositivo sin generar PDFs en el servidor. El recibo es un comprobante interno, NO una factura electrónica (AFIP/ARCA queda para una etapa posterior).

### T17. Rutinas: editar reemplaza los días y ejercicios; el historial queda en la auditoría
- **Por qué:** simplifica el editor (se guarda la rutina completa). La versión anterior queda como foto en la auditoría (antes/después). Al asignar una rutina nueva, la anterior se archiva (no se borra).

### T18. Desactivar personal corta su sesión solo en ese gimnasio
- Se borran las sesiones del panel de ese gimnasio; si la persona es socia u opera otro gimnasio, esos accesos siguen. El contexto de permisos se recalcula en cada request, así que un cambio de rol se aplica al instante.

### T19. El editor de roles muestra solo los permisos de funciones que existen
- Los permisos de módulos futuros (inventario, CRM, etc.) siguen en el catálogo y en los roles por defecto, pero no se muestran ni se pueden quitar desde la pantalla, para no exponer funciones que todavía no existen (regla 30).

### T20. QR dinámico firmado por el servidor (HMAC), con ventanas de 30 segundos
- **Qué:** el portal muestra `FYT2:<idSocio>.<ventana>.<firma>`. La firma es un HMAC-SHA256 con `APP_SECRET` sobre el socio, la ventana y su `qrToken`, así que regenerar el QR invalida todo lo anterior. Recepción acepta la ventana actual y la anterior (±1 por relojes desfasados) y guarda la última ventana usada (`Member.lastQrWindow`). El "consumo" es atómico: dos lecturas simultáneas del mismo código no pasan las dos.
- **Por qué no TOTP con secreto por socio:** el resultado es el mismo, pero con un único secreto del servidor no hay que guardar ni rotar secretos por socio, y el celular no necesita conocer ningún secreto: pide los códigos al servidor.
- **Sin flicker:** la app pide el código actual y los dos siguientes, los dibuja por adelantado y los cambia en el mismo lugar justo al cambiar la ventana. No hay cuenta regresiva ni recarga. Sin conexión, sigue mostrando los códigos que ya tiene (hasta 90 s).

### T21. Huella / Face ID con llaves de acceso WebAuthn (`@simplewebauthn`)
- **Qué:** la primera vez, el socio registra la huella del celular (autenticador de plataforma, con verificación de la persona). Después, cada vez que abre la app, la verifica y el servidor entrega un **pase de desbloqueo**: firmado, atado a la sesión y al socio, válido 12 h y guardado solo en la memoria de la página. Si la app queda más de 5 minutos en segundo plano, vuelve a pedir la huella.
- **Alternativa:** contraseña del portal, si el dispositivo no tiene huella o el socio lo prefiere (con límite de intentos).
- **Datos:** las llaves (`WebAuthnCredential`) son de la persona (modelo global, como `User`), no del gimnasio. El desafío en curso se guarda en la sesión y sirve una sola vez. La huella nunca sale del celular: el servidor solo guarda la clave pública.
- **Configuración:** RP ID y origen salen de `APP_URL`. En producción hace falta **https** y `APP_SECRET`.

### T22. Tareas periódicas (recargos automáticos): cron + respaldo al abrir la app
- **Qué:** `src/server/jobs.ts` corre por gimnasio con un contexto "Sistema" (mismo cliente con aislamiento; en la auditoría figura sin usuario). Hay tres disparadores:
  - `GET /api/cron/diario` con `Authorization: Bearer $CRON_SECRET`, para un cron de producción;
  - `npm run jobs`, manual o con el Programador de tareas de Windows;
  - como respaldo, al abrir el panel o el portal, como mucho una vez por hora por gimnasio y después de responder (`after()`), así que no demora la pantalla.
- **Nunca** desde el registro de asistencia.

### T23. El rol Dueño tiene siempre todos los permisos
- `loadStaffContext` le da al Dueño todos los permisos del catálogo, aunque su rol se haya guardado antes de que existiera uno nuevo (como `finance.totals`). La migración también lo agrega a los roles Dueño existentes.

---

## De negocio

### N1. [CONFIRMADA] Socio con deuda: tolerancia en días, después se bloquea
- Cada gimnasio define **cuántos días de deuda vencida tolera** (Configuración → Reglas y cobranza; por defecto **10**).
  - Dentro del plazo: entra **con advertencia** (amarillo), y recepción ve cuánto debe y hace cuántos días.
  - Pasado el plazo: el ingreso por QR se **bloquea** (rojo en recepción). El portal le dice al socio que su acceso está bloqueado por deuda y cuánto debe.
- Los días se cuentan desde el vencimiento de la **deuda impaga más antigua**. Un pago que deja la deuda dentro del plazo **vuelve a habilitar el acceso automáticamente**: el estado se calcula en el momento, no se guarda.
- Un usuario con permiso de corrección de accesos puede **permitir un ingreso puntual por excepción**, con motivo. Queda en la auditoría ("Ingreso autorizado manualmente").
- La membresía **vencida** sigue restringiendo el ingreso (sin cambios, configurable).
- Se eliminaron la política "permitir / advertir / bloquear" por deuda del gimnasio y la de cada plan: las reemplaza el plazo en días. "Tolerancia 0" equivale a bloquear apenas vence.

### N2. [CONFIRMADA] Tolerancia para pagar: general del gimnasio y opcional por plan
- La cuota vence `inicio + tolerancia`.
- La tolerancia general la define el dueño en Configuración (por defecto 0 días). Cada plan puede tener la suya; si se deja vacía, usa la general.

### N3. [CONFIRMADA] Recargo por mora: automático opcional
- Hay una nueva opción, "Aplicar recargo por mora automáticamente" (por defecto **no**).
  - **Sí:** al vencer el plazo de pago, el recargo del plan se suma solo, **una única vez por cuota**. Si después se anula, no vuelve a aplicarse; lo garantiza la base de datos. Queda auditado como creado por "Sistema".
  - **No:** sigue el botón manual "Recargo" en la ficha. Con el automático activo, el botón se oculta.
- Registrar una asistencia **nunca** genera un recargo: lo aplican las tareas periódicas (T22).

### N4. [CONFIRMADA] Renovación: la nueva membresía empieza el día siguiente al vencimiento anterior (si todavía no venció) o hoy (si ya venció)
- Recepción puede cambiar la fecha de inicio al asignarla.

### N5. [CONFIRMADA] Asignar un plan genera el cargo de la cuota; el cobro es un paso aparte (se puede hacer en la misma pantalla)

### N6. [CONFIRMADA] "Próximo a vencer" = 5 días antes del vencimiento (configurable)

### N7. [CONFIRMADA] Socio congelado: configurable, por defecto bloquea
- Las opciones son permitir, permitir con advertencia o **bloquear** (por defecto).
- Si está bloqueado, recepción y el portal muestran "Membresía congelada hasta el [fecha]".
- Siguen vigentes los límites: 30 días por año y mínimo de 7 días, configurables. Al congelar se extiende el vencimiento.
- Si además tiene deuda bloqueada, gana el bloqueo por deuda (es lo que se puede resolver en el momento).

### N8. [CONFIRMADA] Socio dado de baja: no puede entrar al gimnasio ni al portal; conserva todo su historial y se puede reactivar.

### N9. [CONFIRMADA] El Administrador no ve totales financieros por defecto
- Nuevo permiso **"Ver totales financieros"** (`finance.totals`). El Dueño siempre lo tiene y lo puede dar a cualquier rol desde Personal → Roles.
- Sin ese permiso, se ocultan en pantalla **y no se calculan en el servidor**:
  - la recaudación del mes y su comparación;
  - los gastos del mes;
  - la ganancia estimada;
  - el gráfico de recaudación;
  - los totales de gastos por categoría;
  - los totales de cobros de períodos de más de un día;
  - la exportación de cobros (responde 403).
- Lo que sigue visible con "finanzas": lo recaudado hoy y la deuda acumulada, que se necesitan para operar y cuadrar la caja.
- El Administrador mantiene todo lo demás, salvo personal/roles y auditoría.

### N10. [CONFIRMADA] Los pagos en efectivo requieren una caja abierta; los demás medios no
- Si hay caja abierta, todos los cobros quedan asociados a esa caja para el reporte del turno, pero solo el efectivo cuenta para el arqueo.

### N11. [CONFIRMADA] Salida del gimnasio (si el seguimiento está activo): se registra escaneando de nuevo el QR
- Con el QR dinámico, el segundo escaneo usa el código siguiente: cambia cada 30 s, y el mismo código no se acepta dos veces.

### N12. [CONFIRMADA] El socio ve su foto en el portal pero no puede cambiarla
- Solo recepción y los usuarios con el permiso "Tomar y cambiar fotos de socios" pueden cambiarla. El portal no tiene ninguna opción para subir fotos, y el servidor exige ese permiso (test incluido).

### N13. [PENDIENTE — última prioridad] Varios gimnasios o sucursales por dueño
- Por ahora, un gimnasio por alta: si un dueño tiene dos, se dan de alta como dos clientes (puede usar el mismo email). Queda en [`PENDIENTES.md`](PENDIENTES.md) para cuando el resto esté pulido.

### N14. [CONFIRMADA] QR dinámico con huella / Face ID
- **Experiencia del socio:** abre la app, pone la huella o el Face ID y aparece el QR.
  - El código se renueva solo cada ~30 s, sin parpadeo, sin cuenta regresiva y sin recargas.
  - Mientras la pantalla siga abierta no se vuelve a pedir la huella.
  - Si el celular no tiene huella, usa su contraseña.
  - La huella se registra una sola vez, desde el mismo portal.
  - Detalle técnico en T20 y T21.
- **Recepción** rechaza códigos vencidos, alterados o ya usados. Una captura de pantalla deja de servir en menos de un minuto y no sirve dos veces.
- **El gimnasio** puede desactivar el pedido de huella en Configuración (viene activado).
- **Credencial impresa:** es una opción que el gimnasio activa o no (viene desactivada). Sin ella, no se muestra la credencial y recepción rechaza el QR fijo.
  - **Riesgo:** un QR impreso no cambia. Si alguien lo fotocopia o lo fotografía, puede usarlo. Lo mitiga que recepción ve la foto del socio en cada ingreso, y que regenerar el QR desde la ficha invalida la credencial anterior. Recomendado solo para socios sin celular.
- La búsqueda por nombre o DNI en recepción sigue como alternativa.

### N15. [CONFIRMADA] "Socio inactivo" (alerta de abandono) = con plan vigente y sin ingresos en 30 días (configurable)

### N16. [CONFIRMADA] El dashboard compara la recaudación del mes contra el MISMO tramo del mes anterior
- Ej.: del 1 al 3 de diciembre contra del 1 al 3 de noviembre.

### N17. [CONFIRMADA] La ganancia estimada del mes = cobros − gastos registrados
- Es una referencia, no un balance contable. Requiere el permiso "Ver totales financieros" (N9).

### N18. [CONFIRMADA] Suspender un gimnasio (plataforma) bloquea a su personal y a sus socios, sin borrar datos

### N19. [PENDIENTE] Textos legales provisorios
- `/legal/terminos` y `/legal/privacidad` tienen un texto base (Ley 25.326). **Siguen pendientes de revisión por un abogado** antes de usar el producto con clientes reales.

### N20. [CONFIRMADA] El socio no puede editar sus datos desde el portal
- Los cambios se piden en recepción. Solo puede cambiar su contraseña (y registrar su huella para el QR).
