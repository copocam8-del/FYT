# Pendientes — FYT

Lo que falta o hay que resolver, ordenado por prioridad. Las decisiones de negocio están en [`DECISIONES.md`](DECISIONES.md): la ronda 1 de revisión ya está aplicada; quedan pendientes N13 y N19.

## Antes de usarlo con un gimnasio real

1. **Logo en alta resolución.** `assets/logo.png` y `assets/logo-alternativo.png` son recortes de capturas de pantalla (baja resolución y con fondo negro). Hace falta el original (ideal SVG, o PNG transparente de al menos 1024 px). Al tenerlo: reemplazar `assets/logo.png`, correr `node scripts/generate-icons.mjs` y listo (los íconos de la PWA se regeneran).
2. **Envío de emails.** Hoy los emails (invitaciones, recuperación de contraseña) se escriben en la consola del servidor y la pantalla muestra el enlace para mandarlo por WhatsApp. Falta conectar un proveedor (Resend, Amazon SES o SMTP): implementar `EmailTransport` en `src/server/email.ts`.
3. **Textos legales** (`/legal/terminos` y `/legal/privacidad`): siguen pendientes de revisión por un abogado (N19).
4. **Hosting y backups.** Elegir dónde se publica (por ejemplo Vercel + PostgreSQL administrado, o un VPS) y configurar copias de seguridad automáticas de la base y de la carpeta de archivos (sección 27).
5. **Publicar con https y configurar los secretos.**
   - La huella / Face ID (WebAuthn) y la cámara solo funcionan con **https** (o en `localhost`).
   - `APP_URL` tiene que ser la dirección pública.
   - `APP_SECRET` es obligatorio en producción.
   - Para los recargos automáticos, programar `GET /api/cron/diario` con `CRON_SECRET`, por ejemplo una vez por hora. Si no, se aplican igual al abrir el panel o el portal.
6. **Archivos en la nube.** Las fotos se guardan en disco (`uploads/`). En producción conviene un almacenamiento tipo S3/R2: implementar `FileStorage` en `src/server/storage/index.ts`.

## Funcionalidades de la Fase 2 (siguiente etapa)

- **Notificaciones automáticas** a socios (vencimiento próximo, deuda, inactividad, bienvenida) por email y en el portal. Hoy el portal muestra avisos de pagos y rutinas; faltan las tareas programadas.
- **Centro de alertas configurable** (sección 24). Hoy el dashboard muestra las alertas principales.
- **Informes** con más cortes y exportación a PDF (sección 25). Hoy hay exportación CSV/Excel de cobros.
- **Comunicación y marketing** (sección 20), **asistente** (26), **calendario** (23), **inventario y ventas** (13), **documentación de socios** (17).
- **Cierre automático de ingresos** sin salida a las 6 h: hoy dejan de contarse como "adentro" pasadas 6 h, pero quedan sin hora de salida; falta una tarea programada que los cierre en la base (el campo `autoClosed` ya existe).

## Mejoras de la ronda 1 (opcionales)

- **Recepción con lector de QR dinámico:**
  - verificar con lectores USB reales que leen bien el código `FYT2:` (más largo que el anterior);
  - si hace falta, bajar la densidad del QR o acortar la firma.
- **Huella en varios gimnasios:** la huella es de la persona, así que sirve en todos los gimnasios donde es socia. Hoy se quita desde Cuenta todas juntas; se podría listar por dispositivo.
- **Avisos al socio** cuando se le aplica un recargo automático o se le bloquea el acceso por deuda (va con las notificaciones de la Fase 2).

## Técnicos

- **Row Level Security** de PostgreSQL como cuarta capa de aislamiento (ver T2).
- **Cache Components** de Next.js: cuando sea obligatorio, agregar `<Suspense>` en los layouts (ver T12).
- **Pruebas de punta a punta** (Playwright) del flujo de recepción y del portal.
- **Monitoreo de errores** (Sentry o similar) y logs en producción.

## Última prioridad (cuando el resto de la app esté pulido)

- **N13 — Varios gimnasios o sucursales por dueño.** Hoy cada gimnasio es un alta separada (el dueño puede usar el mismo email y elegir a cuál entrar). Falta:
  - agrupar sucursales bajo una misma cuenta;
  - informes consolidados;
  - socios que puedan usar varias sedes;
  - personal compartido.
