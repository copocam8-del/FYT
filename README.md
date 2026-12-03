# FYT

Plataforma SaaS de gestión integral para gimnasios (nombre provisional): panel administrativo, portal del socio mobile-first y administración central. Las tres partes son PWA instalables.

**Empezá por [`RESUMEN.md`](RESUMEN.md)**: qué está hecho, cómo instalarlo en Windows paso a paso, usuarios de prueba y decisiones para revisar.

## Documentación
- [`docs/DEFINICION_PRODUCTO.md`](docs/DEFINICION_PRODUCTO.md): definición funcional.
- [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md): stack, multitenancy, seguridad y PWA.
- [`docs/MODELO_DATOS.md`](docs/MODELO_DATOS.md): entidades y esquema.
- [`docs/PLAN_FASES.md`](docs/PLAN_FASES.md): MVP y próximas etapas.
- [`docs/DECISIONES.md`](docs/DECISIONES.md): decisiones técnicas y de negocio ([REVISAR]).
- [`docs/PENDIENTES.md`](docs/PENDIENTES.md): lo que falta.

## Inicio rápido
```powershell
docker compose up -d
Copy-Item .env.example .env
npm install
npm run db:deploy
npm run db:seed
npm run dev
```
Abrí http://localhost:3000. Usuario `dueno@ironclub.test` con contraseña `Demo1234`.

## Estructura
```
src/
  app/            Rutas: (auth) login · admin/ panel · socio/ portal · plataforma/ · api/
  components/     UI compartida, gráficos, formularios por módulo
  config/         Marca, módulos opcionales, navegación (cambiar la marca: config/brand.ts)
  server/
    db/           Cliente Prisma y cliente con aislamiento por gimnasio (tenantDb)
    auth/         Sesiones, permisos, guards
    modules/      Lógica de negocio por módulo (socios, cobros, acceso, caja, rutinas…)
  lib/            Fechas, dinero, utilidades
prisma/           Esquema, migraciones y datos de ejemplo
tests/            Tests (aislamiento, permisos, cuenta corriente, acceso, portal…)
```

![FYT](assets/logo.png)
