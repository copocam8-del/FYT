# Plan de desarrollo por fases — FYT

> Sección 31, puntos 5, 8, 9 y 10. Estado al día en [`RESUMEN.md`](../RESUMEN.md).

## Módulos y dependencias

```mermaid
flowchart LR
  BASE[Base: tenants, auth, roles, configuración, módulos] --> SOC[Socios + foto]
  SOC --> MEM[Planes y membresías]
  MEM --> CC[Cargos, pagos y cuenta corriente]
  CC --> ACC[Control de acceso QR]
  CC --> CAJA[Caja y gastos]
  ACC --> DASH[Dashboard]
  CAJA --> DASH
  SOC --> RUT[Rutinas]
  ACC --> PORTAL[Portal del socio]
  CC --> PORTAL
  RUT --> PORTAL
  DASH --> ALERT[Centro de alertas]
  DASH --> INF[Informes y exportación]
  INF --> ASIS[Asistente por consultas]
  CC --> INV[Inventario y ventas]
  INV --> PROV[Proveedores y compras]
  SOC --> CRM[CRM / socios potenciales]
  SOC --> COM[Comunicación y automatizaciones]
```

Regla: un módulo solo **lee** datos de los que dependen; nunca duplica información (por ejemplo, el dashboard no guarda
"recaudación del día": la calcula desde los pagos).

## Fase 0 — Planificación ✅
Arquitectura, modelo de datos, plan, decisiones.

## Fase 1 — MVP (lo mínimo para que un gimnasio opere todos los días)

| # | Módulo | Alcance MVP |
|---|---|---|
| 1 | Base técnica | Multitenancy con aislamiento real, login, sesiones, invitaciones, roles y permisos editables, configuración del gimnasio (marca, contacto, reglas), módulos opcionales, layouts responsive, PWA instalable, auditoría. |
| 2 | Plataforma | Alta, listado, suspensión y módulos de gimnasios clientes. |
| 3 | Socios | Alta solo desde el panel, foto con cámara o archivo (historial), ficha integral, búsqueda, baja/reactivación con historial, QR personal y credencial imprimible. |
| 4 | Planes y membresías | Planes configurables; asignar/renovar; cancelar; congelar (opcional); pruebas (opcional). |
| 5 | Pagos y cuenta corriente | Cargos, pagos totales y parciales, imputación automática, saldo a favor, recibos, anulaciones, medios de pago, recargos manuales. |
| 6 | Control de acceso | Escaneo QR con cámara o lector, búsqueda por nombre/DNI, semáforo, reglas por gimnasio, registro de asistencia, salidas y capacidad (opcionales), correcciones autorizadas. |
| 7 | Dashboard | Indicadores clicables, gráficos de asistencia y recaudación, alertas principales. |
| 8 | Caja y gastos | Apertura, cierre con arqueo, ingresos/egresos/retiros, gastos por categoría, historial. |
| 9 | Rutinas | Biblioteca de ejercicios, rutina por días, asignación, historial, vista en el portal. |
| 10 | Portal del socio | Inicio, QR, membresía, pagos, rutina, asistencias, avisos, WhatsApp. |
| 11 | Empleados | Alta de empleados con rol y acceso. |
| 12 | Seed | 2 gimnasios de ejemplo para mostrar el aislamiento. |

## Fase 2 — Gestión completa

Centro de alertas configurable · Informes con filtros y exportación PDF/Excel · Comunicación (comunicados, segmentos, plantillas, email) y automatizaciones (bienvenida, vencimientos, deudas, inactividad) ·
Asistente por consultas estructuradas · Calendario administrativo · Inventario y ventas (con cargo a cuenta corriente) · Documentación de socios con vencimientos.

## Fase 3 — Módulos opcionales restantes

CRM con recordatorios · Invitados · Proveedores y compras (cuentas por pagar) · Equipamiento y mantenimiento · Recursos humanos · Encuestas y reseñas · Incidentes · Evolución física.

## Fase 4 — Escala comercial (interno del propietario; **no visible para los gimnasios**)

- Sucursales múltiples por gimnasio.
- Facturación de la plataforma a los gimnasios (planes del SaaS, cobros recurrentes).
- Pagos online de cuotas por parte del socio (Mercado Pago) — requiere decisión de negocio.
- WhatsApp Business API.
- Asistente generativo con IA.
- App nativa (si la PWA no alcanza en algún caso).
- Facturación electrónica AFIP/ARCA.

## Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Fuga de datos entre gimnasios | Crítico (legal y comercial) | Tres capas de aislamiento + tests automáticos obligatorios en cada cambio. |
| Errores en dinero (saldo mal calculado, pagos duplicados) | Alto | Cargos/pagos/imputaciones con transacciones; sin edición destructiva; tests del ledger. |
| Recepción lenta en horas pico | Alto (experiencia) | Pantalla de acceso con foco automático, lector USB tipo teclado, respuesta en < 300 ms, sin pasos extra. |
| Cámara bloqueada (HTTPS / permisos del navegador) | Medio | Producción solo con HTTPS; alternativas: lector USB y búsqueda por nombre/DNI. |
| Datos personales y fotos | Alto | Acceso controlado, sin URLs públicas, aceptación de términos, auditoría. Revisión legal (Ley 25.326) antes de vender. |
| Alcance enorme | Alto (plazos) | Fases; módulos opcionales desacoplados; nada de "futuras" visible. |
| Correos no configurados | Medio | Interfaz de envío con implementación de consola; links de invitación visibles para copiar mientras tanto. |
| Zona horaria (vencimientos que cambian de día) | Medio | Fechas de calendario como `DATE`; "hoy" calculado en la zona del gimnasio. |

## Decisiones pendientes de negocio

Ver la lista marcada **[REVISAR]** en [`DECISIONES.md`](DECISIONES.md).
