# Pendientes — FYT

Lo que falta o hay que resolver, ordenado por prioridad. Las decisiones de negocio a confirmar están en [`DECISIONES.md`](DECISIONES.md) (marcadas **[REVISAR]**).

## Antes de usarlo con un gimnasio real

1. **Logo en alta resolución.** `assets/logo.png` y `assets/logo-alternativo.png` son recortes de capturas de pantalla (baja resolución y con fondo negro). Hace falta el original (ideal SVG, o PNG transparente de al menos 1024 px). Al tenerlo: reemplazar `assets/logo.png`, correr `node scripts/generate-icons.mjs` y listo (los íconos de la PWA se regeneran).
2. **Envío de emails.** Hoy los emails (invitaciones, recuperación de contraseña) se escriben en la consola del servidor y la pantalla muestra el enlace para mandarlo por WhatsApp. Falta conectar un proveedor (Resend, Amazon SES o SMTP): implementar `EmailTransport` en `src/server/email.ts`.
3. **Textos legales** (`/legal/terminos` y `/legal/privacidad`): revisión de un abogado.
4. **Hosting y backups.** Elegir dónde se publica (por ejemplo Vercel + PostgreSQL administrado, o un VPS) y configurar copias de seguridad automáticas de la base y de la carpeta de archivos (sección 27).
5. **Archivos en la nube.** Las fotos se guardan en disco (`uploads/`). En producción conviene un almacenamiento tipo S3/R2: implementar `FileStorage` en `src/server/storage/index.ts`.

## Funcionalidades de la Fase 2 (siguiente etapa)

- **Notificaciones automáticas** a socios (vencimiento próximo, deuda, inactividad, bienvenida) por email y en el portal. Hoy el portal muestra avisos de pagos y rutinas; faltan las tareas programadas.
- **Centro de alertas configurable** (sección 24). Hoy el dashboard muestra las alertas principales.
- **Informes** con más cortes y exportación a PDF (sección 25). Hoy hay exportación CSV/Excel de cobros.
- **Comunicación y marketing** (sección 20), **asistente** (26), **calendario** (23), **inventario y ventas** (13), **documentación de socios** (17).
- **Cierre automático de ingresos** sin salida a las 6 h: hoy dejan de contarse como "adentro" pasadas 6 h, pero quedan sin hora de salida; falta una tarea programada que los cierre en la base (el campo `autoClosed` ya existe).

## Técnicos

- **Row Level Security** de PostgreSQL como cuarta capa de aislamiento (ver T2).
- **Cache Components** de Next.js: cuando sea obligatorio, agregar `<Suspense>` en los layouts (ver T12).
- **Pruebas de punta a punta** (Playwright) del flujo de recepción y del portal.
- **Monitoreo de errores** (Sentry o similar) y logs en producción.
