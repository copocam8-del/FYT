# Resumen del trabajo — FYT

Plataforma SaaS multitenant para gimnasios: **panel administrativo** responsive, **portal del socio** mobile-first y **administración central** de la plataforma. Las tres son PWA instalables.

---

## 1. Qué quedó hecho y funcionando

Está construido todo el **MVP (Fase 1)** de [`docs/PLAN_FASES.md`](docs/PLAN_FASES.md). Se verificó así:

- **115 tests automáticos** pasan (incluye los de la ronda 1 de revisión de decisiones).
- El proyecto compila para producción.
- El lint pasa sin errores.
- Todas las pantallas se probaron en un navegador real, en celular y en desktop, con los datos de ejemplo.
- Se probó el login real: dueño, socio con dos gimnasios y contraseña incorrecta.

### Ronda 1 de revisión de decisiones (aplicada)
Todos los cambios de [`docs/REVISION_DECISIONES_1.md`](docs/REVISION_DECISIONES_1.md) están hechos y con tests. El detalle de cada uno está en [`docs/DECISIONES.md`](docs/DECISIONES.md), marcado **[CONFIRMADA]**.

- **Deuda (N1):**
  - se toleran X días de deuda vencida (por defecto 10) con advertencia; después se bloquea el ingreso por QR;
  - al pagar se habilita solo;
  - se puede permitir un ingreso por excepción, que queda auditado.
- **Tolerancia para pagar (N2):** general del gimnasio y opcional por plan.
- **Recargo por mora automático (N3):** opcional, una sola vez por cuota, auditado. Nunca lo genera una asistencia.
- **Congelados (N7):** permitir / advertir / bloquear (por defecto bloquea). El portal dice "congelada hasta [fecha]".
- **Totales financieros (N9):**
  - nuevo permiso "Ver totales financieros";
  - el Administrador no lo tiene por defecto;
  - se oculta en pantalla y se bloquea en el servidor.
- **Foto (N12):** el socio la ve pero no la puede cambiar.
- **QR dinámico (N14):**
  - cambia cada 30 s sin que se note;
  - se muestra después de huella / Face ID (o contraseña);
  - recepción rechaza códigos vencidos, alterados o repetidos;
  - la credencial impresa es opcional.

### Base técnica
- **Multitenant con aislamiento real**, en tres capas:
  - la sesión define el gimnasio;
  - un cliente de base de datos agrega y exige el gimnasio en cada consulta;
  - claves foráneas compuestas hacen que PostgreSQL rechace cualquier cruce entre gimnasios.

  Hay tests que intentan leer y escribir datos de otro gimnasio y comprueban que falla.
- **Login** con email y contraseña:
  - sesiones revocables y bloqueo por intentos fallidos;
  - recuperación de contraseña e invitaciones por enlace.
  - Una misma persona puede ser socia o empleada de varios gimnasios y elige dónde entrar.
- **Roles y permisos** editables:
  - por defecto vienen Dueño, Administrador, Recepcionista, Entrenador y Personal administrativo;
  - el rol Dueño está protegido;
  - cada operación verifica el permiso **en el servidor**.
- **Configuración por gimnasio**: nombre, logo, color, contacto, WhatsApp, reglas de acceso, congelamiento, medios de pago y categorías de gastos.
- **Módulos opcionales** que se activan por gimnasio: congelamiento, seguimiento de salidas, capacidad máxima y pruebas. Las funciones futuras no se muestran en ningún lado.
- **Auditoría** de todas las operaciones sensibles, con el antes y el después. Nada se borra: se anula o se archiva.
- **Marca centralizada** en `src/config/brand.ts` (nombre, logo, color).

### Panel administrativo
| Sección | Qué hace |
|---|---|
| Inicio (dashboard) | Indicadores clicables, alertas, recaudación diaria, asistencia diaria y horarios pico |
| Recepción | QR dinámico con cámara del celular o PC o con lector USB, búsqueda por nombre o DNI, semáforo verde, amarillo o rojo con foto, estado y deuda, "permitir igual" (auditado), personas adentro y capacidad |
| Socios | Listado con filtros (deuda, por vencer, vencidos, nuevos, bajas). Ficha completa: foto obligatoria con cámara, membresías, cuenta corriente, asistencias, rutinas e historial. Invitación al portal y credencial impresa (si el gimnasio la habilita) |
| Cobros | Pagos totales y parciales, saldo a favor, recibos imprimibles, anulaciones, filtros por período y medio, exportación a Excel |
| Caja | Apertura, movimientos, cierre con arqueo e historial con diferencias |
| Gastos | Por categoría, desde caja o no, con anulación |
| Planes | Precio, duración, tolerancia propia (o la general) y recargo por mora |
| Rutinas | Editor por días, plantillas, biblioteca de ejercicios, historial e impresión |
| Asistencias | Registro por período, ranking y socios que dejaron de venir (con WhatsApp) |
| Personal | Empleados, acceso al panel por invitación, roles y permisos |
| Configuración | Gimnasio, reglas, módulos, medios de pago y categorías |
| Auditoría | Quién hizo qué y cuándo |

### Portal del socio (mobile-first; en desktop queda angosto y centrado)
- **Inicio**: QR dinámico para entrar (con huella / Face ID), estado, vencimiento, saldo, último ingreso y avisos. Si está bloqueado por deuda, muestra cuánto debe.
- **Membresía** actual e historial.
- **Pagos**: cuotas pendientes y comprobantes.
- **Rutina**, **visitas** y **avisos**.
- **Cuenta**: datos del gimnasio, botón de WhatsApp, cambio de contraseña y huella registrada.
- El socio no puede modificar nada del gimnasio.

### Administración central (dueño del software)
- Alta de gimnasios, con invitación al dueño.
- Listado con métricas.
- Suspender y reactivar gimnasios.
- Módulos por gimnasio.

---

## 2. Cómo instalarlo y correrlo en tu PC (Windows, paso a paso)

### Lo que necesitás instalar una sola vez
1. **Node.js 24 o más nuevo**: https://nodejs.org (botón "LTS", instalar con todo por defecto).
2. **Docker Desktop**: https://www.docker.com/products/docker-desktop. Se usa para la base de datos. Abrilo una vez y esperá a que diga "Engine running".
3. **Git**: https://git-scm.com/download/win. Si ya clonaste el proyecto, ya lo tenés.

### Primera vez
Abrí **PowerShell** en la carpeta del proyecto: en el Explorador, entrá a la carpeta `FYT`, hacé clic en la barra de dirección, escribí `powershell` y Enter. Después corré estos comandos de a uno:

```powershell
# 1. Levantar la base de datos (Docker Desktop tiene que estar abierto)
docker compose up -d

# 2. Crear el archivo de configuración a partir del ejemplo
Copy-Item .env.example .env

# 3. Instalar las dependencias (tarda unos minutos la primera vez)
npm install

# 4. Crear las tablas en la base de datos
npm run db:deploy

# 5. Cargar los datos de ejemplo (2 gimnasios con socios, pagos y asistencias)
npm run db:seed

# 6. Arrancar la aplicación
npm run dev
```

Abrí **http://localhost:3000** en el navegador.

### Usuarios de prueba (contraseña de todos: `Demo1234`)
| Usuario | Qué ve |
|---|---|
| `dueno@ironclub.test` | Panel completo del gimnasio **Iron Club** |
| `recepcion@ironclub.test` | Panel con permisos de recepción |
| `profe@ironclub.test` | Panel de entrenador (rutinas) |
| `dueno@titangym.test` | Panel de **Titán Gym**. No ve nada de Iron Club, y esto demuestra el aislamiento |
| `socio@ironclub.test` | Portal del socio. Es socio de los dos gimnasios, así que elige a cuál entrar |
| `admin@fyt.app` | Administración central de la plataforma |

**Tip:** para probar el portal como en el celular, en Chrome apretá `F12` y después el ícono de celular (o `Ctrl+Shift+M`).

### Las veces siguientes
```powershell
docker compose up -d
npm run dev
```

### Otros comandos útiles
| Comando | Para qué |
|---|---|
| `npm test` | Corre los tests (usa una base aparte, `fyt_test`, que se crea sola) |
| `npm run check` | Typecheck + lint + tests (lo que se corre antes de cada commit) |
| `npm run db:seed` | Vuelve a cargar los datos de ejemplo. **Borra todo lo que haya en la base de desarrollo** |
| `npm run db:studio` | Abre un visor de la base de datos en el navegador |
| `npm run build` y después `npm start` | Versión de producción (más rápida; necesaria para probar la instalación como app). Necesita `APP_SECRET` en `.env` |
| `npm run jobs` | Corre las tareas periódicas (recargos automáticos por mora) en todos los gimnasios |

### Si algo falla
- **"Can't reach database server"**: Docker Desktop no está abierto, o falta `docker compose up -d`.
- **El puerto 3000 está ocupado**: `npm run dev -- -p 3001` y entrá a http://localhost:3001.
- **La cámara no anda**: el navegador pide permiso la primera vez. Fuera de `localhost`, la cámara solo funciona con `https`.
- **La huella / Face ID no aparece**:
  - en la PC suele no haber lector, así que el portal ofrece "Usar mi contraseña";
  - en el celular necesita `https` (o `localhost`);
  - para probar sin huella, se desactiva en Configuración → Reglas y cobranza.
- **"Falta APP_SECRET"** al correr `npm start`: agregá a `.env` una línea `APP_SECRET="..."` con 32 o más caracteres al azar (ver `.env.example`).
- **Los emails**: todavía no se envían de verdad. El enlace de invitación aparece en pantalla para copiarlo y mandarlo por WhatsApp, y también en la consola donde corre `npm run dev`.

---

## 3. Qué quedó pendiente y siguiente paso recomendado

El detalle está en [`docs/PENDIENTES.md`](docs/PENDIENTES.md). Lo principal:

1. **Logo original en alta resolución.** Los actuales son recortes de capturas, con fondo negro.
2. **Conectar un servicio de email** para invitaciones, recuperación de contraseña y avisos.
3. **Revisión legal** de términos y privacidad.
4. **Publicarlo** (hosting, dominio con https, backups y almacenamiento de fotos en la nube).
5. **Fase 2**: notificaciones automáticas a socios (vencimientos, deudas, inactividad), centro de alertas, informes con PDF, comunicación, calendario e inventario.

### Siguiente paso recomendado
1. **Probá los cambios de la ronda 1**, sobre todo el QR dinámico desde un celular real con `https`, y el bloqueo por deuda en recepción.
2. Probalo con los usuarios de ejemplo, idealmente con alguien de recepción de un gimnasio real.
3. Después: **email + publicación en un servidor de prueba** para que un gimnasio piloto lo use, y en paralelo arrancar la Fase 2 por las **notificaciones automáticas**, que es lo que más valor suma al día a día.

---

## 4. Decisiones de negocio

La **ronda 1 de revisión ya está aplicada**: todas quedaron **[CONFIRMADA]** en [`docs/DECISIONES.md`](docs/DECISIONES.md), salvo estas dos, que siguen pendientes:

| # | Pendiente |
|---|---|
| N13 | Varios gimnasios o sucursales por dueño: última prioridad, cuando el resto esté pulido (ver `docs/PENDIENTES.md`) |
| N19 | Textos legales: falta la revisión de un abogado |

No quedan decisiones [REVISAR] abiertas. Una sola advertencia de la ronda 1: **la credencial impresa es un QR fijo**. Si alguien la fotocopia, puede usarla. Por eso viene desactivada y se recomienda solo para socios sin celular (detalle en N14).
