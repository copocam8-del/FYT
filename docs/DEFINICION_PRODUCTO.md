# PROYECTO: PLATAFORMA SAAS DE GESTIÓN INTEGRAL PARA GIMNASIOS

Quiero desarrollar una plataforma profesional, comercial y escalable de gestión integral para gimnasios tradicionales, principalmente orientados a musculación, pesas y entrenamiento individual.

El objetivo es crear un producto que pueda comercializarse a muchos gimnasios, donde cada establecimiento tenga su propio espacio, información, usuarios, configuración y administración.

Quiero que trabajemos en este proyecto con una visión profesional, como si estuviéramos desarrollando un software comercial que posteriormente tendrá múltiples clientes.

**IMPORTANTE: Antes de comenzar a programar, analizá este documento completo. Necesito que entiendas el producto, sus funcionalidades, las relaciones entre módulos y las reglas del negocio. No quiero que empieces a desarrollar sin tener una planificación clara.**

---

# 1. CONCEPTO GENERAL

La aplicación será un sistema de gestión integral para gimnasios.

Debe permitir que el dueño administre prácticamente todo desde un único lugar:

- Socios.
- Membresías.
- Cuotas y pagos.
- Control de acceso.
- Asistencias.
- Rutinas y entrenamientos.
- Entrenadores.
- Empleados.
- Caja y finanzas.
- Gastos e ingresos.
- Inventario.
- Ventas internas.
- Proveedores.
- Compras.
- Instalaciones y equipamiento.
- Comunicación con socios.
- Socios potenciales.
- Informes y estadísticas.
- Documentación.
- Encuestas.
- Alertas.
- Calendario administrativo.

No quiero una aplicación de reservas ni una plataforma de clases grupales. El enfoque es la administración integral de gimnasios tradicionales.

Todo debe estar conectado. No quiero módulos aislados ni información duplicada.

Ejemplo: cuando se registra un pago, debe actualizarse automáticamente la cuenta corriente del socio, su estado de membresía, los indicadores financieros y los informes correspondientes.

# 2. ARQUITECTURA MULTITENANT (OBLIGATORIA)

Esta es una de las decisiones más importantes del proyecto.

La plataforma debe ser multitenant desde su concepción.

Esto significa que distintos gimnasios podrán contratar y utilizar el mismo sistema, pero cada uno tendrá su propio entorno independiente.

Cada gimnasio tendrá:

- Sus propios socios.
- Sus propios empleados.
- Sus propias membresías.
- Sus propios precios.
- Sus propias rutinas.
- Sus propios pagos.
- Sus propias cajas.
- Sus propios gastos.
- Sus propios productos.
- Sus propios proveedores.
- Sus propios informes.
- Sus propias configuraciones.
- Su propia identidad visual.

La información de un gimnasio jamás podrá ser consultada ni modificada por otro.

Implementar aislamiento de datos real entre tenants, validaciones de permisos y seguridad en todas las operaciones del backend.

No alcanza con ocultar información desde el frontend.

También debe existir una administración central de la plataforma, exclusiva para el propietario del software.

Esta administración central permitirá gestionar los gimnasios clientes, sus cuentas y el funcionamiento general de la plataforma.

IMPORTANTE:
El administrador central de la plataforma es diferente del administrador de cada gimnasio.

Los gimnasios no deben visualizar herramientas internas de administración del producto ni funcionalidades futuras que todavía no estén disponibles.

# 3. PWA Y EXPERIENCIA MULTIDISPOSITIVO

Quiero que el sistema sea una Progressive Web App (PWA).

Debe poder instalarse desde el navegador y utilizarse desde celulares sin necesidad de publicar inicialmente una aplicación nativa en Play Store o App Store.

Habrá dos experiencias diferenciadas:

## A. Panel administrativo

Debe funcionar en:

- Computadoras.
- Notebooks.
- Tablets.
- Celulares.

En computadoras quiero un panel administrativo amplio, profesional, con menú lateral, dashboard, tablas, gráficos y navegación clara.

En celulares debe adaptarse correctamente, sin perder funcionalidades.

No quiero simplemente achicar la versión de computadora: debe existir una experiencia móvil bien diseñada.

## B. Portal del socio

El portal del socio será exclusivamente una experiencia mobile-first.

Los socios podrán acceder desde sus celulares, instalarlo como PWA y consultar toda su información.

También podrán abrirlo desde una computadora, pero quiero que conserve el formato visual de celular: una interfaz estrecha, centrada y diseñada como una aplicación móvil.

No quiero que al abrirlo desde una computadora se transforme en un dashboard administrativo.

Las dos experiencias deben estar conectadas a la misma información del gimnasio.

# 4. IDENTIDAD VISUAL

Todavía no está definido el nombre comercial del producto.

Por ahora utilizaremos un nombre provisional y dejaremos la marca preparada para cambiarse posteriormente.

## Identidad visual inicial

Quiero una estética:

- Deportiva.
- Moderna.
- Tecnológica.
- Profesional.
- Dinámica.
- Limpia.
- Visualmente atractiva.

Paleta inicial:

- Negro.
- Blanco.
- Celeste fluor.

El celeste fluor debe utilizarse como color de acento, para botones, indicadores y elementos destacados.

No quiero una interfaz sobrecargada ni demasiados colores.

## Personalización por gimnasio

Cada gimnasio debe poder personalizar su propia identidad visual:

- Nombre.
- Logotipo.
- Colores principales.
- Colores secundarios.
- Información de contacto.
- Datos comerciales.
- Horarios.
- Preferencias visuales.

La personalización de un gimnasio no puede modificar la identidad visual de los demás.

# 5. PANEL ADMINISTRATIVO

Será el corazón del sistema.

Debe contar con un dashboard principal con indicadores y estadísticas.

## Dashboard

Mostrar:

- Cantidad total de socios.
- Socios activos.
- Socios inactivos.
- Nuevos socios.
- Bajas.
- Socios próximos a vencer.
- Socios con deudas.
- Asistencia diaria.
- Asistencia semanal.
- Horarios de mayor concurrencia.
- Horarios de menor concurrencia.
- Recaudación diaria.
- Recaudación mensual.
- Gastos.
- Ganancias estimadas.
- Deudas acumuladas.
- Ventas.

Los indicadores deben ser interactivos.

Por ejemplo, al tocar «Socios con deuda», debe abrirse el listado de esos socios.

Incluir gráficos, comparaciones y alertas.

# 6. SOCIOS

El alta de socios solamente podrá realizarse desde el panel administrativo.

No habrá registro público libre.

Cada socio tendrá una ficha individual.

## Datos personales

- Nombre y apellido.
- DNI.
- Fecha de nacimiento.
- Teléfono.
- Email.
- Dirección.
- Fecha de inscripción.
- Fotografía de perfil.

## Fotografía obligatoria

Cada socio debe tener una fotografía.

Cuando recepción registra a una persona, podrá tomarle una fotografía y cargarla directamente en su ficha.

La fotografía deberá aparecer en:

- Ficha individual.
- Listados de socios.
- Control de acceso.
- Pantallas de recepción.

Debe poder actualizarse y conservar un historial de modificaciones.

La fotografía estará disponible únicamente para los usuarios autorizados y, si el gimnasio lo permite, para el propio socio dentro de su portal.

No implementar reconocimiento facial automático.

## Ficha del socio

Debe integrar:

- Datos personales.
- Fotografía.
- Membresía actual.
- Historial de membresías.
- Pagos.
- Deudas.
- Cuenta corriente.
- Asistencias.
- Últimos ingresos.
- Rutinas.
- Historial de rutinas.
- Compras.
- Documentación.
- Observaciones.
- Historial cronológico de actividad.

Los socios dados de baja no deben eliminarse definitivamente.

Debe ser posible reactivarlos conservando su historial completo.

# 7. CONTROL DE ACCESO Y ASISTENCIA

Este módulo es fundamental.

El método principal de ingreso será mediante QR personal del socio.

## Funcionamiento

1. El socio llega al gimnasio.
2. Muestra su QR personal desde el celular o una credencial física.
3. Recepción escanea el QR mediante una cámara o lector.
4. El sistema identifica automáticamente al socio.
5. Aparece su fotografía, nombre y estado de membresía.
6. Se registra la asistencia con fecha y hora.
7. El socio ingresa.

El socio no debe tener que iniciar sesión en recepción, completar formularios ni realizar pasos adicionales.

## Información que ve recepción

- Fotografía.
- Nombre.
- Membresía.
- Estado.
- Fecha de vencimiento.
- Último pago.
- Deuda pendiente.
- Último ingreso.

## Indicadores visuales

- Verde: socio al día.
- Amarillo: deuda o próximo vencimiento.
- Rojo: membresía vencida o acceso restringido.

## Reglas de acceso

Cada gimnasio podrá configurar qué sucede cuando un socio tiene una deuda:

- Permitir el ingreso.
- Permitirlo con advertencia.
- Restringir el ingreso.

La decisión depende del gimnasio.

El sistema nunca debe modificar automáticamente una deuda ni generar un pago por registrar una asistencia.

## Métodos alternativos

Si el socio no tiene celular:

- Recepción puede buscarlo por nombre.
- Recepción puede buscarlo por DNI.
- Puede utilizar una credencial física con QR.

No implementar como método principal el QR público del gimnasio para autocheck-in.

## Seguimiento de entradas y salidas

El registro de entradas será obligatorio para mantener estadísticas confiables.

El seguimiento de salidas será configurable.

Si está habilitado, permitirá conocer:

- Personas actualmente dentro.
- Horario de entrada.
- Horario de salida.
- Tiempo de permanencia.
- Ocupación actual.
- Horarios pico.

Contemplar olvidos de salida y permitir correcciones autorizadas.

## Capacidad

El gimnasio podrá configurar una capacidad máxima.

El sistema mostrará cantidad de personas dentro y porcentaje de ocupación.

# 8. MEMBRESÍAS, CUOTAS Y PAGOS

Debe existir un administrador de planes y membresías.

Cada gimnasio podrá crear sus propios planes.

Configurar:

- Nombre del plan.
- Precio.
- Duración.
- Fecha de inicio.
- Fecha de vencimiento.
- Modalidad de pago.
- Tolerancia.
- Mora.
- Reglas de acceso.
- Condiciones especiales.

Permitir mensualidades, quincenales, semanales, pases diarios y otras modalidades.

## Pagos

- Pagos completos.
- Pagos parciales.
- Métodos de pago.
- Comprobantes.
- Recibos.
- Historial.
- Deudas.
- Pagos pendientes.

## Congelamiento de membresías

Será opcional.

Cada gimnasio decide si permite congelar membresías.

Si lo habilita, podrá configurar cantidad de días, condiciones, motivos y modificaciones de vencimiento.

## Bajas y reactivaciones

Mantener historial de bajas y permitir reactivar socios.

## Períodos de prueba

Cada gimnasio decide:

- Si ofrece períodos gratuitos.
- Cuántos días duran.
- Si ofrece un pase de prueba de un día.
- Si no ofrece pruebas.

Debe ser configurable y no obligatorio.

# 9. PORTAL DEL SOCIO

Cada socio tendrá un portal personal.

El administrador crea su cuenta y envía una invitación por email para activar el acceso.

El socio no puede registrarse libremente.

El portal mostrará:

## Inicio

- Fotografía.
- Nombre.
- Membresía actual.
- Estado de cuenta.
- Próximo vencimiento.
- Último ingreso.
- Avisos importantes.

## Membresías

- Plan contratado.
- Precio.
- Inicio.
- Vencimiento.
- Historial.

## Pagos

- Pagos realizados.
- Deudas.
- Cuotas pendientes.
- Comprobantes.

## Rutinas

- Rutina actual.
- Ejercicios.
- Series.
- Repeticiones.
- Pesos.
- Descansos.
- Observaciones.

## Asistencias

- Historial de visitas.
- Fechas.
- Horarios.

## Notificaciones

Notificaciones internas y emails sobre:

- Bienvenida.
- Pagos.
- Deudas.
- Vencimientos.
- Cambios de membresía.
- Inactividad.
- Comunicados.
- Promociones.

Incluir un botón para contactar al gimnasio por WhatsApp.

El socio no podrá administrar el gimnasio, modificar sus membresías, contratar planes ni realizar reservas.

# 10. RUTINAS Y ENTRENAMIENTOS

Los entrenadores podrán crear rutinas y asignarlas a socios.

Incluir:

- Biblioteca de ejercicios.
- Nombre del ejercicio.
- Series.
- Repeticiones.
- Peso.
- Descansos.
- Observaciones.
- Objetivos.
- Progresiones.
- Historial de rutinas.

Cuando el entrenador modifica una rutina, el socio debe visualizar automáticamente la versión actualizada en su portal.

La evolución física podrá contemplarse como módulo opcional secundario.

# 11. EMPLEADOS Y PERMISOS

El dueño podrá crear empleados y asignar roles.

Roles iniciales:

- Dueño.
- Administrador.
- Recepcionista.
- Entrenador.
- Personal administrativo.

El dueño podrá personalizar los permisos.

Ejemplo:

Un recepcionista puede registrar socios, cobrar cuotas y controlar ingresos, pero no necesariamente acceder a los informes financieros completos.

Registrar las acciones importantes realizadas por cada usuario.

# 12. CAJA Y FINANZAS

Incluir:

- Apertura de caja.
- Cierre de caja.
- Ingresos.
- Egresos.
- Cobros.
- Gastos.
- Retiros.
- Diferencias de caja.
- Dinero esperado.
- Dinero real.
- Historial de movimientos.

Registrar quién realizó cada operación.

Permitir clasificar gastos:

- Alquiler.
- Servicios.
- Sueldos.
- Mantenimiento.
- Equipamiento.
- Otros.

Generar informes financieros.

# 13. INVENTARIO Y VENTAS

Este módulo será opcional.

Permitir administrar:

- Productos.
- Categorías.
- Precios.
- Stock.
- Ventas.
- Movimientos.
- Alertas de stock bajo.
- Productos más vendidos.

No implementar una tienda online.

Las compras de los socios podrán cargarse a su cuenta corriente.

Ejemplo:

Cuota: $35.000.
Producto: $10.000.
Deuda total: $45.000.

Permitir pagos parciales y mantener el historial.

# 14. PROVEEDORES Y COMPRAS

Módulo opcional.

Incluir:

- Proveedores.
- Contactos.
- Productos.
- Compras.
- Facturas.
- Pagos pendientes.
- Fechas de vencimiento.
- Historial.

Las compras deben actualizar el inventario y las cuentas por pagar cuando corresponda.

# 15. INSTALACIONES Y EQUIPAMIENTO

Administrar máquinas y equipamiento.

Registrar:

- Nombre.
- Categoría.
- Marca.
- Fecha de adquisición.
- Ubicación.
- Estado.
- Observaciones.
- Mantenimiento.
- Reparaciones.
- Gastos.

Incluir alertas de mantenimiento preventivo y equipos fuera de servicio.

# 16. RECURSOS HUMANOS

Administración de empleados:

- Legajos.
- Datos personales.
- Cargo.
- Fecha de ingreso.
- Sueldo acordado.
- Horarios.
- Asistencia.
- Ausencias.
- Vacaciones.
- Licencias.
- Documentación.
- Historial de pagos.

Permitir seguimiento de liquidaciones y horas trabajadas, sin presentarlo como reemplazo de un sistema profesional de liquidación laboral.

# 17. DOCUMENTACIÓN DE SOCIOS

Permitir almacenar:

- Fichas de inscripción.
- Reglamentos aceptados.
- Autorizaciones.
- Certificados requeridos.
- Documentos adicionales.

Cada gimnasio podrá definir qué documentación solicita.

Incluir vencimientos y alertas cuando corresponda.

# 18. SOCIOS POTENCIALES Y CRM

Crear un módulo para personas que consultaron por el gimnasio pero todavía no se inscribieron.

Registrar:

- Nombre.
- Teléfono.
- Email.
- Origen del contacto.
- Fecha de consulta.
- Plan de interés.
- Observaciones.
- Estado del seguimiento.
- Próximo contacto.

Ejemplos de origen:

- Instagram.
- WhatsApp.
- Facebook.
- Recomendación.
- Visita presencial.

## Recordatorios

Permitir configurar recordatorios para volver a contactar a las personas.

Ejemplo:

Una persona consultó por Instagram y no se inscribió.

El sistema puede crear un recordatorio para siete días después.

El empleado recibe una notificación para realizar el seguimiento.

También contemplar campañas y mensajes, según los canales disponibles.

# 19. INVITADOS

Permitir que un socio lleve invitados al gimnasio.

Registrar:

- Nombre del invitado.
- Datos de contacto, si corresponde.
- Socio que lo invitó.
- Fecha de visita.
- Cantidad de visitas.
- Si tuvo costo o fue gratuito.

Cada gimnasio podrá configurar las condiciones de ingreso de invitados.

# 20. COMUNICACIÓN Y MARKETING

Crear un módulo de comunicación.

Permitir:

- Mensajes individuales.
- Comunicados generales.
- Segmentación de socios.
- Campañas.
- Programación.
- Plantillas.
- Historial.

Canales iniciales:

- Email.
- Notificaciones dentro del portal.

No implementar WhatsApp Business API inicialmente.

El botón de WhatsApp del portal será un enlace para iniciar una conversación.

Automatizaciones configurables:

- Bienvenida.
- Vencimientos.
- Deudas.
- Pagos.
- Inactividad.
- Promociones.
- Recuperación de socios.

# 21. ENCUESTAS Y RESEÑAS

Incluir encuestas internas dentro del portal.

Ejemplos:

- Calificación de instalaciones.
- Limpieza.
- Atención.
- Entrenadores.
- Sugerencias.

Las respuestas deben llegar al panel administrativo y permitir visualizar estadísticas.

También permitir configurar un enlace externo a Google Maps para que los socios puedan dejar reseñas públicas.

# 22. HISTORIAL DE INCIDENTES

Permitir registrar situaciones ocurridas dentro del establecimiento:

- Accidentes.
- Objetos perdidos.
- Problemas de comportamiento.
- Conflictos.
- Otros incidentes.

Registrar fecha, descripción, personas involucradas y responsable del registro.

Debe contar con permisos restringidos.

# 23. CALENDARIO ADMINISTRATIVO

Calendario mensual con:

- Feriados.
- Cierres.
- Mantenimiento.
- Reuniones.
- Eventos.
- Vencimientos.
- Pagos a proveedores.
- Recordatorios.

# 24. ALERTAS INTELIGENTES

Crear un centro de alertas.

Debe reunir información de todos los módulos.

Ejemplos:

- Socios con deudas.
- Membresías próximas a vencer.
- Socios inactivos.
- Caja con diferencias.
- Stock bajo.
- Máquinas pendientes de mantenimiento.
- Documentación vencida.
- Nuevos socios.
- Cambios importantes en asistencia.

El dueño no debería tener que recorrer todas las secciones para conocer los problemas importantes del gimnasio.

Las reglas de alertas deben ser configurables.

# 25. INFORMES Y EXPORTACIONES

Crear informes de:

- Socios.
- Asistencia.
- Ingresos.
- Egresos.
- Deudas.
- Ventas.
- Inventario.
- Empleados.
- Membresías.
- Rendimiento general.

Permitir filtros por:

- Semana.
- Mes.
- Trimestre.
- Año.
- Período personalizado.

Exportar en PDF y Excel.

# 26. ASISTENTE INTELIGENTE

Incorporar un asistente para el dueño basado inicialmente en consultas a datos reales del sistema.

No quiero depender de una API de inteligencia artificial paga para comenzar.

Debe poder responder consultas como:

- ¿Cuánto recaudamos este mes?
- ¿Cuáles fueron los horarios más concurridos?
- ¿Qué socios tienen más de 30 días sin venir?
- ¿Cuántos socios nuevos tuvimos?
- ¿Cuánto dinero nos deben?
- ¿Cuáles son los gastos más importantes?
- ¿Qué socios dejaron de asistir?

Comenzar con consultas estructuradas, métricas y reglas internas.

Dejar un asistente generativo avanzado como posibilidad futura.

# 27. COPIAS DE SEGURIDAD Y SEGURIDAD

La seguridad es fundamental.

Implementar:

- Autenticación segura.
- Control de permisos.
- Aislamiento multitenant.
- Validación de operaciones.
- Protección de datos personales.
- Auditoría.
- Copias de seguridad automáticas.
- Recuperación ante fallos.
- Historial de cambios.

Registrar operaciones importantes:

- Alta de socios.
- Modificación de cuotas.
- Pagos.
- Gastos.
- Modificación de rutinas.
- Cambios de permisos.
- Modificaciones de membresías.

Cuando corresponda, guardar valor anterior, valor nuevo, usuario y fecha.

Las fotografías y documentos personales deben tener acceso controlado.

Contemplar aceptación de términos y privacidad.

# 28. MÓDULOS OPCIONALES Y CONFIGURACIÓN

La plataforma debe distinguir tres categorías:

**FUNCIONALIDADES OBLIGATORIAS**

Son la base del producto y están disponibles para todos los gimnasios.

**FUNCIONALIDADES OPCIONALES**

Cada gimnasio puede activarlas o desactivarlas.

Ejemplos:

- Congelamiento de membresías.
- Seguimiento de salidas.
- Capacidad máxima.
- Inventario.
- Proveedores.
- Compras.
- Encuestas.
- Evolución física.
- CRM.
- Invitados.
- Períodos de prueba.

Cuando un módulo opcional está desactivado:

- No debe aparecer en la navegación.
- No debe generar pantallas innecesarias.
- No debe confundir al usuario.
- No debe interferir con el resto del sistema.

**FUNCIONALIDADES FUTURAS**

Son ideas que quedan exclusivamente en la planificación interna del propietario del producto.

No deben aparecer en los paneles de los gimnasios, ni como módulos bloqueados, ni como opciones pendientes.

# 29. FUNCIONALIDADES PARA SEGUNDA ETAPA

Tener presente que en el futuro podría incorporarse gestión de múltiples sucursales.

No es parte del MVP.

Sin embargo, la arquitectura debe permitir ampliar el sistema sin tener que reconstruirlo desde cero.

# 30. REGLAS IMPORTANTES DEL PRODUCTO

Quiero que respetes estos principios durante todo el desarrollo:

1. Todo debe estar conectado.
2. No duplicar información.
3. Cada gimnasio debe tener datos completamente independientes.
4. El dueño debe poder configurar el sistema.
5. Los empleados deben tener permisos diferenciados.
6. El sistema debe ser fácil de utilizar.
7. La experiencia móvil debe estar muy bien resuelta.
8. El portal del socio debe ser sencillo.
9. No agregar funcionalidades innecesarias.
10. Priorizar seguridad, escalabilidad y mantenimiento.
11. No eliminar información histórica importante.
12. Registrar operaciones financieras y administrativas.
13. Los módulos opcionales deben poder activarse y desactivarse.
14. No mostrar funcionalidades futuras a los gimnasios.

---

# 31. CÓMO QUIERO QUE TRABAJEMOS

Quiero que trabajemos de manera ordenada y profesional.

No quiero que generes toda la aplicación de golpe.

Primero necesito que:

1. Analices el producto completo.
2. Identifiques las entidades y relaciones principales.
3. Propongas una arquitectura técnica adecuada.
4. Definas cómo implementar el multitenancy.
5. Organices los módulos y sus dependencias.
6. Propongas una estructura de base de datos.
7. Definas el funcionamiento de las dos experiencias PWA.
8. Separes el MVP de las siguientes etapas.
9. Identifiques riesgos, posibles conflictos y decisiones pendientes.
10. Propongas un plan de desarrollo por fases.

Quiero que me expliques las decisiones técnicas importantes antes de implementarlas.

No quiero que tomes decisiones que modifiquen el funcionamiento del negocio sin consultarme.

Si detectás que una funcionalidad puede resolverse mejor de otra manera, proponeme la alternativa y explicame por qué.

Quiero código limpio, modular, mantenible y preparado para crecer.

No quiero soluciones improvisadas que después tengamos que rehacer.

**IMPORTANTE: Este documento es la definición funcional del producto. Debe utilizarse como referencia principal durante todo el desarrollo. Si en conversaciones posteriores tomamos nuevas decisiones, deben incorporarse a esta definición y respetarse.**

Nuestro objetivo es construir un software comercial completo, profesional y escalable que podamos ofrecer a distintos gimnasios.