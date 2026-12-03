# Revisión de decisiones de negocio — ronda 1

Respuestas del dueño del producto a las decisiones [REVISAR] de `docs/DECISIONES.md`.
Aplicá estos cambios, actualizá `DECISIONES.md` (marcá cada una como **[CONFIRMADA]** con la versión final) y agregá tests donde corresponda.

## Cambios a implementar

### N1. Socio con deuda → plazo configurable y bloqueo del QR
- Cada gimnasio configura **cuántos días de deuda vencida** se toleran antes de bloquear el ingreso (por ejemplo, 10 días).
- Mientras la deuda está dentro de ese plazo: ingreso **permitido con advertencia** (amarillo en recepción).
- Cuando se supera el plazo: **se bloquea el ingreso con el QR** (rojo en recepción, y en el portal el socio ve que su acceso está bloqueado por deuda y cuánto debe).
- Al registrarse el pago que deja la deuda dentro del plazo, el acceso se habilita automáticamente.
- Mantener la opción de que un usuario autorizado permita un ingreso puntual como excepción, y que quede en auditoría.
- La membresía vencida sigue restringiendo el ingreso (sin cambios).

### N2. Tolerancia → la configura el dueño
- La tolerancia (días para pagar desde el inicio de la membresía) tiene que ser editable por el dueño desde Configuración, con un valor por defecto a nivel gimnasio y la posibilidad de definirla por plan.

### N3. Recargo por mora → lo elige cada gimnasio
- Nueva opción en Configuración: **"Aplicar recargo por mora automáticamente"** (sí/no).
  - **Sí:** al vencer el plazo de pago, el recargo del plan se suma solo a la cuenta corriente del socio (una sola vez por cargo, sin duplicar), con registro en auditoría.
  - **No:** se mantiene el botón "Aplicar recargo" en recepción, como hoy.
- El sistema nunca debe generar recargos por registrar una asistencia.

### N7. Socio congelado → misma lógica configurable que N1
- Cada gimnasio decide qué pasa si un socio con la membresía congelada intenta entrar: **permitir**, **permitir con advertencia** o **bloquear**. Por defecto: **bloquear**.
- Si lo bloquea, el portal le muestra al socio que su membresía está congelada hasta tal fecha.

### N9. Rol Administrador → sin ver el dinero del mes
- Además de lo que ya no puede (personal, roles, auditoría), el Administrador **por defecto no ve los totales financieros**: recaudación del mes, ganancia estimada, gastos totales e informes financieros.
- Hacelo como un permiso separado (por ejemplo, `finanzas.ver_totales`) que el dueño puede activar para cualquier rol desde la pantalla de roles.
- Ocultá esos indicadores en el dashboard y bloqueá también los endpoints en el backend.

### N12. Foto del socio → la ve pero no la cambia
- El socio ve su foto en el portal, pero **no puede cambiarla**. Solo recepción y los usuarios autorizados pueden actualizarla.

### N14. QR que no se pueda compartir
- Reemplazá el QR fijo del portal por un **QR dinámico** que se renueva cada ~30 segundos (código firmado y con vencimiento, tipo TOTP). Recepción rechaza los códigos vencidos o reutilizados. Una captura de pantalla deja de servir.
- **Huella / Face ID para mostrar el QR, activado por defecto**, con WebAuthn (passkeys) desde la PWA. El socio registra su biometría una vez desde el portal. Si el dispositivo no lo soporta, se usa la contraseña del portal. El gimnasio puede desactivarlo desde Configuración, pero viene encendido.
- **Experiencia del socio (clave):** abre la app → pone la huella o Face ID → aparece el QR. Nada más. El QR se renueva en segundo plano sin que el socio lo note: sin parpadeos, sin cuenta regresiva visible, sin saltos de pantalla ni recargas (reemplazá la imagen de forma suave, generando el siguiente código antes de que venza el actual). Mientras la pantalla siga abierta no vuelve a pedir la huella.
- La **credencial física** (para socios sin celular) sigue existiendo, pero como opción que el gimnasio activa o no, porque un QR impreso es estático. Anotá ese riesgo en DECISIONES.
- La búsqueda por nombre o DNI en recepción se mantiene como alternativa.

## Confirmadas sin cambios
- **N10:** el efectivo exige caja abierta; los demás medios no.
- **N20:** el socio no edita sus datos desde el portal; solo cambia su contraseña.
- **N4, N5, N6, N8, N11, N15, N16, N17, N18:** quedan como están.

## Para más adelante
- **N13:** la gestión de varios gimnasios o sucursales por dueño se hace al final, cuando el resto de la app esté impecable. Agregalo a `docs/PENDIENTES.md` con esa prioridad.
- **N19:** los textos legales siguen pendientes de revisión por un abogado.
