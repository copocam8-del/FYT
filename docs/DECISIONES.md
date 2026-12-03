# Registro de decisiones — FYT

Cada decisión importante con su motivo y alternativas. Las de **negocio** están marcadas **[REVISAR]**: son las que el dueño del producto tiene que confirmar o cambiar.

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

---

## De negocio — [REVISAR]

### N1. [REVISAR] Socio con deuda: por defecto "permitir con advertencia"; membresía vencida: por defecto "restringir"
- Ambas reglas se cambian en Configuración → Acceso, y cada plan puede tener su propia regla de deuda.
- "Deuda" = cargos con fecha de vencimiento ya pasada y sin pagar del todo.

### N2. [REVISAR] Tolerancia (`graceDays`) = días para pagar desde el inicio de la membresía
- Un cargo de cuota vence `inicio + tolerancia`. Antes de eso el socio no figura "con deuda".

### N3. [REVISAR] El recargo por mora NO se aplica automáticamente
- El plan guarda el recargo sugerido; recepción lo aplica con un botón ("Aplicar recargo"). Así nunca aparece una deuda que el gimnasio no decidió. Se puede automatizar más adelante si el dueño lo prefiere.

### N4. [REVISAR] Renovación: la nueva membresía empieza el día siguiente al vencimiento anterior (si todavía no venció) o hoy (si ya venció)
- Recepción puede cambiar la fecha de inicio al asignarla.

### N5. [REVISAR] Asignar un plan genera el cargo de la cuota; el cobro es un paso aparte (se puede hacer en la misma pantalla)
- Así queda registrada la deuda si el socio no paga en el momento.

### N6. [REVISAR] "Próximo a vencer" = 5 días antes del vencimiento (configurable)

### N7. [REVISAR] Socio congelado: se le permite el ingreso con advertencia
- Al congelar se extiende el vencimiento por los días congelados.
- Límite por defecto: 30 días por año y mínimo 7 días por congelamiento (configurables).

### N8. [REVISAR] Socio dado de baja: no puede entrar al gimnasio ni al portal; conserva todo su historial y se puede reactivar.

### N9. [REVISAR] El rol "Administrador" tiene todos los permisos excepto administrar personal/roles y ver la auditoría (reservados al Dueño)

### N10. [REVISAR] Los pagos en efectivo requieren una caja abierta; los demás medios (transferencia, tarjeta, Mercado Pago) no
- Si hay caja abierta, todos los cobros quedan asociados a esa caja para el reporte del turno, pero solo el efectivo cuenta para el arqueo.

### N11. [REVISAR] Salida del gimnasio (si el seguimiento está activo): se registra escaneando de nuevo el QR
- Las entradas sin salida se cierran solas en el reporte (marcadas como "salida no registrada") y un usuario autorizado puede corregirlas.

### N12. [REVISAR] El socio ve su propia foto en el portal (configurable por gimnasio)

### N13. [REVISAR] Un único gimnasio por cuenta de dueño en el alta desde la plataforma
- Si un dueño tiene dos gimnasios, hoy se dan de alta como dos clientes (puede usar el mismo email). Las sucursales quedan para la segunda etapa.

### N14. [REVISAR] El portal del socio muestra su QR como credencial digital
- El socio entra mostrando el QR desde el celular (o la credencial impresa). Si alguien comparte su QR, la foto en recepción permite detectarlo. Se puede regenerar el QR desde la ficha.

### N15. [REVISAR] "Socio inactivo" (alerta de abandono) = con plan vigente y sin ingresos en 30 días (configurable)

### N16. [REVISAR] El dashboard compara la recaudación del mes contra el MISMO tramo del mes anterior
- Ej.: del 1 al 3 de diciembre contra del 1 al 3 de noviembre. Comparar contra el mes anterior completo daría siempre "abajo" a principio de mes.

### N17. [REVISAR] La ganancia estimada del mes = cobros − gastos registrados
- No incluye sueldos si no se cargan como gasto, ni impuestos. Es una referencia, no un balance contable.

### N18. [REVISAR] Suspender un gimnasio (plataforma) bloquea a su personal y a sus socios, sin borrar datos
- Pensado para falta de pago del abono. Al reactivarlo todo vuelve como estaba.

### N19. [REVISAR] Textos legales provisorios
- `/legal/terminos` y `/legal/privacidad` tienen un texto base (Ley 25.326). Los tiene que revisar un abogado antes de usar el producto con clientes reales. El gimnasio figura como responsable de los datos y la plataforma como encargada del tratamiento.

### N20. [REVISAR] El socio no puede editar sus datos desde el portal
- Los cambios se piden en recepción, para que la ficha (DNI, foto, contacto de emergencia) sea siempre la validada por el gimnasio. Solo puede cambiar su contraseña.

