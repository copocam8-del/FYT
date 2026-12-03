# FYT — Instrucciones para Claude Code

## Qué es este proyecto
Plataforma SaaS multitenant de gestión integral para gimnasios (PWA: panel administrativo + portal del socio mobile-first).
La definición funcional completa y obligatoria está en **`docs/DEFINICION_PRODUCTO.md`**. Leela entera antes de empezar y usala como referencia principal en todo momento.

- Nombre provisional del producto: **FYT** (la marca tiene que poder cambiarse fácil: centralizá nombre, logo y colores en un solo lugar de configuración).
- Logo: `assets/logo.png` (principal) y `assets/logo-alternativo.png`. Son recortes de capturas de pantalla, de baja resolución: usalos como están y dejá anotado en PENDIENTES que hace falta la versión original en alta.
- Paleta: negro, blanco y celeste flúor como acento (tomá el celeste del logo).

## Modo de trabajo: AUTÓNOMO
El dueño del proyecto está durmiendo y pidió explícitamente que hagas **todo lo que puedas solo**. Esto reemplaza, para esta etapa, el pedido de la sección 31 del documento de consultar antes de decidir:

- **No hagas preguntas ni esperes aprobación.** Si algo es ambiguo, elegí la opción más razonable y profesional, y seguí.
- **Anotá cada decisión importante** (técnica o de negocio) en `docs/DECISIONES.md`: qué decidiste, por qué y qué alternativas había. Las decisiones de negocio marcalas con **[REVISAR]** para que el dueño las confirme.
- Respetá siempre las reglas del producto (sección 30): multitenant real con aislamiento en el backend, nada de funcionalidades futuras visibles para los gimnasios, módulos opcionales activables, no borrar historial, auditoría de operaciones.

## Orden de trabajo
1. **Planificación** (sección 31, puntos 1 a 10) en `docs/`:
   - `ARQUITECTURA.md`: stack, multitenancy, seguridad, las dos experiencias PWA.
   - `MODELO_DATOS.md`: entidades, relaciones y esquema de base de datos.
   - `PLAN_FASES.md`: MVP vs etapas siguientes, módulos y dependencias, riesgos.
2. **Base técnica**: proyecto inicial, autenticación, multitenancy con aislamiento real, roles y permisos, configuración por gimnasio y módulos opcionales, layout del panel admin (responsive) y del portal del socio (mobile-first, angosto y centrado en desktop), PWA instalable.
3. **Módulos del MVP**, en el orden de dependencias del plan (socios con foto → membresías y pagos con cuenta corriente → control de acceso con QR → dashboard → caja → rutinas → portal del socio → el resto).
4. Datos de ejemplo (seed) con al menos 2 gimnasios para demostrar el aislamiento.

Stack sugerido (podés cambiarlo si tenés una buena razón, y la anotás): TypeScript, Next.js, PostgreSQL con Prisma, tenant_id en todas las tablas + Row Level Security o filtro obligatorio en una capa de acceso a datos, Tailwind.

## Calidad
- Código limpio, modular y tipado. Nada improvisado que haya que rehacer.
- Escribí tests para lo crítico: aislamiento entre tenants, permisos, pagos y cuenta corriente, reglas de acceso.
- Antes de cada commit, verificá que compile, que pasen los tests y el lint.
- **Commits frecuentes y chicos**, con mensajes claros en español. Pusheá seguido para que no se pierda trabajo.

## Al terminar (o si te quedás sin tiempo)
Dejá `RESUMEN.md` en la raíz con:
- Qué quedó hecho y funcionando.
- Cómo instalar y correr el proyecto en local paso a paso (pensado para alguien que no es experto, en Windows).
- Qué quedó pendiente y cuál es el siguiente paso recomendado.
- Lista de decisiones marcadas [REVISAR].
