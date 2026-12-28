# PROGRESS.md

Plan vigente: informe "Plan: refactor del Dashboard personal" (Claude Docs, 18 nov 2026). El plan original ("Plan: Dashboard personal") queda como histórico. Este archivo es el punto de reanudación.

## Estado actual (refactor, 18 nov 2026)

Orden del refactor: 1 Limpieza · 2 Diseño C «Contraste claro» · 3 Ajustes único · 4 Inversiones · 5 Bancos (Enable Banking) · 6 Patrimonio al día + Análisis · 7 Armario v3 · 8 Tareas (una sección automática por tarea) · 9 Repaso y APK.

- [x] **Limpieza (rama `limpieza-modulos`):** fuera Calendario (la agenda queda en Hoy), Contenido, Estudio de vídeo, Gimnasio, IA (asistente, agentes, cruces, resúmenes semanales) y sus workflows. Cerebro pasa a `/cerebro`. Medidas corporales (`body_measurements`) pasan a Nutrición. Permisos de Google reducidos a calendario (lectura) y hojas (lectura).
- [x] Datos exportados a JSON fuera del repo antes de borrar.
- [x] `studio/` y la skill `editar-video` movidas a la carpeta `estudio-video` (al lado de este repo), para la futura app de escritorio.
- [x] Migración `drop_removed_modules` aplicada en Supabase (18 nov 2026) y `database.types.ts` actualizado.
- [ ] Borrar a mano el bucket vacío `studio` en Supabase → Storage.
- [x] **Diseño C «Contraste claro» (20 nov 2026):** `DESIGN.md` reescrito; tokens Okabe-Ito en `globals.css` (celeste Finanzas, verde azulado Nutrición, púrpura Armario, hueso Cerebro/Tareas, amarillo atención, naranja gastos y bajadas, bermellón `--extra` en lugar de `--gym`); Atkinson Hyperlegible Next en toda la app; subidas y bajadas con ▲▼ además del color (`trendClass` en `src/lib/trend.ts`); sin tracking negativo. Skill `impeccable` copiada (solo instrucciones, sin su binario).
- [x] **Ajustes único (20 nov 2026):** `/ajustes` con secciones (lista a la izquierda en escritorio; lista → detalle en móvil): Cuenta (perfil y sesión), Conexiones (estado de Google, IA y Hugging Face; tokens del Cerebro), Finanzas (Cuentas y Categorías y reglas, movidas desde `/finanzas/*` con redirecciones), Nutrición (hoja de control), Armario (ciudad) y Datos (exportar todo a JSON en `/api/export` sin secretos; borrar un módulo escribiendo «borrar <módulo>»). Finanzas pierde su pestaña Ajustes; «Añadir activo a mano» y la lista de activos quedan en `/finanzas/inversiones/activos` hasta rehacer Inversiones.
- [x] **Inversiones (20 nov 2026):** la pantalla principal es la lista de posiciones con pestañas Abiertas / Cerradas y menú «…» (Comprar más, Vender, Cerrar posición, Editar, Eliminar). Al tocar una posición se abre un panel (hoja inferior en móvil) con participaciones, coste medio, precio, valor, plusvalía, **origen del precio a la vista** con «Cambiar fuente», acciones y sus operaciones con editar y borrar en línea. «+ Nueva compra» fijo (abajo a la derecha en móvil): busca el activo por nombre, ticker o ISIN y, si no existe, lo crea. Importar y exportar en un menú. Se quitan las páginas Operaciones, Activos y ficha de activo (redirigen a la lista).
- [x] **Patrimonio al día + Análisis (20 nov 2026):** tabla `net_worth_snapshots` (una foto diaria; migración aplicada) y función `account_last_movements`. Patrimonio guarda la foto de hoy al abrirse, tiene vista «Meses / Días», dice de cuándo son los precios y los movimientos y avisa (con ! y en amarillo) si una fuente lleva más de 3 días sin datos, con el botón para arreglarlo ahí mismo. Cron diario de Vercel (`/api/cron/daily`, 05:17 UTC) que actualiza precios y guarda la foto aunque no abras la app. Plan y Métricas pasan a una sola pestaña, **Análisis** (`/finanzas/analisis`).
- [ ] Raúl: añadir en Vercel `CRON_SECRET` (texto largo aleatorio) y `SUPABASE_SECRET_KEY` (Supabase → Settings → API Keys → Secret key) para que funcione el cron diario. Sin ellas la app sigue igual, solo que la foto diaria y los precios se actualizan al abrir la app.
- [ ] **Fase 5, Bancos (pendiente de Raúl):** crear cuenta gratuita en Enable Banking (modo restringido, cuentas propias), registrar la app y comprobar si salen BBVA y B100. Necesito el ID de la app y su clave privada en Vercel (`ENABLE_BANKING_APP_ID`, `ENABLE_BANKING_PRIVATE_KEY`).
- [x] **Armario v3 (20 nov 2026):** pensado para daltonismo. La IA nombra cada color con precisión («azul marino oscuro», «verde oliva») con su tono claro/medio/oscuro y hex, además del dibujo, tejido y formalidad; el color dominante medido en la foto sin fondo es la segunda opinión y, si no coinciden, la prenda queda marcada «revisar con luz natural». Los colores se editan en texto. Pestañas: **Hoy** (plan del día, sacado del primer evento de Google Calendar si lo hay, + tiempo → hasta 3 outfits en collage plano, «Otra opción», «Me lo pongo», «Guardar»), **¿Combina?** (foto de lo que llevas o 2–4 prendas → cada color en palabras, veredicto con ✓/!/✕ y arreglo concreto), **Prendas** (filtros por tipo, color, ocasión y última vez puesta) y **Outfits** (favoritos). Reglas fijas (`checkOutfit`): como mucho un color protagonista, nunca dos prendas con dibujo y aviso de poco contraste claro/oscuro. Migración `wardrobe_v3` aplicada (`color_details`, `pattern`, `fabric`, `formality`, `needs_review`, `favorite` y tabla `wardrobe_wears`). Fuera el maniquí, el carrusel 3D y «Probar en mí» (Hugging Face): `HF_TOKEN` ya no hace falta.
- [x] **Tareas (20 nov 2026):** módulo `/tareas` con una sección automática por tarea. Migración `scheduled_tasks` aplicada (`scheduled_tasks`, `task_runs`, `task_items` con RLS y la función `task_call`, que comprueba el token del cerebro). Herramientas nuevas en el conector único: `register_task`, `get_task_context`, `save_item` (los datos se validan contra los campos declarados), `mark_items_removed` y `save_task_summary`. Portada con una tarjeta por tarea (cuándo corrió, si fue bien, qué encontró, aviso si lleva más de 3 días sin correr) y vista genérica por tarea: Nuevos · Favoritos · Vistos · Descartados, filtro, orden por campo, ejecuciones y Configuración (criterios en JSON, archivar). El Radar de inmuebles pasa a `/tareas/inmuebles` como tarea con vista propia (las herramientas antiguas siguen funcionando). Menú: Tareas entra; en móvil la barra es Hoy, Finanzas, Nutrición, Armario y «Más» (Cerebro, Tareas, Ajustes). En Hoy salen avisos de resultados nuevos.
- [x] Desde el 20 nov Raúl autoriza también a aplicar las migraciones directamente.
- [x] **Rediseño «Cristal tipo visionOS» (20 nov 2026):** elegido por Raúl entre varias direcciones (quería un cambio de diseño de la app, no solo de colores). Fondo con luces de color difuminadas, bloques de cristal esmerilado, menú lateral flotante de cristal en escritorio y cápsula flotante abajo en móvil, botones y pestañas activas en cápsula blanca, menús y diálogos en cristal denso, letra Inter. Se mantienen la paleta Okabe-Ito y las reglas para daltonismo (▲▼, «!», texto).
- [x] Desde el 20 nov Raúl autoriza a completar fases y mergear sin pedir permiso (con la CI en verde).

### Nueva estructura (propuesta aprobada el 20 nov 2026, artifact «Nueva estructura del Dashboard»)

- [x] **1 · Estructura e Inversiones propia:** barra superior flotante en escritorio (secciones en el centro, Ajustes como icono) y barra inferior en móvil con Hoy, Finanzas, Inversiones, Nutrición y «Más» (Armario, Tareas, Cerebro, Ajustes). Cada sección tiene cabecera con título y subsecciones en control segmentado (`SectionHead`, `SectionTabs`). Inversiones sale de Finanzas a `/inversiones` con Resumen (valor y evolución 1S–Todo, plusvalía abierta, ganancia total, YTD y pesos de todas las posiciones), Posiciones (la lista de siempre y reparto por tipo) y Rentabilidad (por periodos con anualizada, por meses con barras y pestañas de año + «Todos» en cuadrícula, por años y ganancia diaria). Finanzas queda en Patrimonio · Gastos · Análisis; Importar extracto pasa a Ajustes → Finanzas. Redirecciones desde las rutas viejas.
- [x] **2 · Ficha de posición y MSCI World:** el panel de cada posición enseña su evolución 1D, 1S, 1M, YTD, 1A, 3A y 5A (`/api/investments/history` pide el histórico largo a Yahoo o Morningstar aunque la compra sea reciente; si falla, usa los precios guardados). Rentabilidad compara cada periodo con el MSCI World (ETF IWDA.AS en euros, cierres guardados 6 h) y el bloque YTD del Resumen lo enseña al lado.
- [x] **3 · Finanzas:** salario sacado de los extractos (movimientos de la categoría Nómina; si un mes no hay, el salario fijo de Ajustes → Finanzas) frente a lo gastado en Gastos y en Análisis. Cuenta tipo «Casa de apuestas» con saldo apuntado a mano (aviso a los 30 días) y resultado neto de Apuestas en Análisis. Botón «Sincronizar extractos»: lee los PDF del BBVA de la carpeta «Extractos» de Drive con tu propia sesión de Google (permiso `drive.readonly`), los categoriza con las reglas y anota cada PDF en `statement_files` para no repetirlo. Excel de 2024 y 2025 y extractos de 2026 cargados en la BD (no en el repo). Permiso `drive.readonly` ya añadido.
- [x] **4 · Tareas:** pantalla completa por tarea: resumen de la última ejecución, Nuevos y Siguiendo arriba; filtros Nuevos · Favoritos · Todos · Descartados; resultados en tarjetas (precio grande con su bajada), tabla (3+ cifras) o por día (con fecha), deducido de los campos o elegido con `view` en `register_task`; al tocar uno, su detalle al lado (en el móvil a pantalla completa) con la evolución del precio. Cada resultado guarda sus 30 valores anteriores (`task_items.history`, `changed_at` → «Cambio»). Tipos nuevos `percent` y `boolean` (filtro «Solo …» activado por defecto). Ajustes → Tareas: párrafo para copiar y archivar. Párrafo añadido a Fondo value, Portátiles, Zapatillas y Planes. **Falta (Raúl):** activar el conector del Cerebro en «Vigilar ofertas portátiles» y «Fondo value diario».
- [x] **Arreglo (22 nov):** la ficha de una empresa del fondo (y la de un portátil) se rompía: llamaba desde el servidor a `shortDate`, que vivía en un módulo de cliente. Ahora está en `src/lib/tasks/fields.ts`. Además, los ticks del gráfico ya no se repiten con precios pequeños (paso decimal).
- [x] **Patrimonio en móvil (23 nov):** en «Reparto» los % van siempre en la leyenda (una fila por parte en móvil: nombre, importe y %) y en la barra solo en tramos ≥ 20 %, sin desbordarse. El cambio Meses/Días de «Evolución del patrimonio» ya no sube al inicio de la página (`scroll={false}`).
- [x] **Análisis más limpio (23 nov):** el gráfico «Ahorro» ya no junta barras ni meses en móvil (separación entre meses, eje más estrecho y un mes rotulado de cada dos en pantallas pequeñas). El bloque «Inversiones» sale de Análisis: lo que tenía ya estaba en Inversiones → Rentabilidad, a cuya tabla «Por años» se suma la columna de plusvalías realizadas (FIFO).
- [x] **Filtros de Alimentos (23 nov):** primera fila, las comidas del plan activo (cada una muestra los alimentos que admite, con sus versiones cocidas); segunda, los macros como estaban. Fuera la fila de apartados, que repetía los macros (la vista «Por apartados» sigue).
- [x] **Cheat meals mejor estimados (23 nov):** la IA ya no da solo el total (salían 1700 kcal redondas para comidas muy distintas): desglosa plato a plato con gramos y macros, la app suma, usa los macros (4/4/9) cuando la kcal de un plato no cuadra y guarda el desglose en la nota. Igual con la foto del plato.
- [x] **Marcar todo como leído (26 nov):** botón en Tareas → Todas (todas las tareas), en cada tarea y en el radar de inmuebles. Los pisos tienen ahora «visto» aparte del estado de decisión (`property_listings.seen_at`, migración `property_seen` aplicada): abrir la ficha lo marca, y el contador de nuevos solo cuenta los «Nuevo» sin ver.
- [x] **Cartera desde el correo de MyInvestor (30 nov):** botón «Actualizar desde el correo» en Inversiones → Posiciones. Lee con la API de Gmail (permiso `gmail.readonly`, se da con «Reconectar» en Ajustes → Conexiones) los correos de la etiqueta MYINVESTOR desde la última operación de MyInvestor menos 45 días: confirmaciones de operación de valores (compras, ventas, suscripciones, reembolsos) y traspasos de IIC (un correo por lado). Ignora transferencias y rechazos. Guarda cada operación con `external_id = gmail:<id>` y el neto en euros con comisiones; no duplica las que ya estaban de otra importación (mismo ISIN y tipo, ±8 días y participaciones casi iguales, porque el CSV trae la fecha de la orden y 3 decimales). Crea el activo si el ISIN es nuevo (el precio se resuelve solo). Parser en `src/lib/investments/myinvestor-mail.ts` con pruebas sobre correos sintéticos. Comprobado con los 19 correos de operaciones desde el 14 sep: todos emparejan con lo que ya hay. **Falta (Raúl):** activar la Gmail API en el proyecto de Google Cloud y pulsar «Reconectar».
- [x] **Apartados plegables (10 dic):** en toda la app, tocar el título de un apartado (`TileTitle`, ahora componente de cliente en `src/components/tile-title.tsx`) lo pliega o lo despliega; queda visible solo la fila del título (con sus botones). Flecha que gira, `aria-expanded`, y se recuerda por página en el navegador (localStorage). El CSS está en `globals.css` (`section[data-collapsed]`). Las tablas por tipo de la base de fondos y la calculadora de raciones usan ya `TileTitle`.
- [x] **Fondos y Carteras separados, buscador y benchmark propio (10 dic):** Inversiones tiene dos pestañas. **Fondos** (`/inversiones/fondos`, con `/importar`, `/tipos` y `/exportar`) es tu base: una tabla por tipo con métricas, alta por ISIN, importación y tipos. **Carteras** (`/inversiones/carteras`) es el creador: un buscador (combobox accesible, teclado incluido) que busca a la vez en tu base y en Morningstar por nombre o ISIN (`morningstarFind`); cada resultado dice «En tu base» o «No está en tu base». Al elegir uno de fuera se da de alta con el tipo que encaja con su categoría (`typeFromCategory`) y se descargan sus precios al momento; el fondo entra en la cartera con peso 0 y el campo de peso queda listo para escribir. En el móvil cada fondo de la cartera es una fila compacta (nombre, tipo e importe; métricas y peso debajo). **Benchmark por cartera** (columna `fund_portfolios.benchmark`, migración `fund_portfolio_benchmark` aplicada): mezcla de índices con pesos; «Proponer según la cartera» asigna a cada fondo su índice (MSCI World, World Small Cap, EM IMI, deuda euro 1-3 y 15-30 años, renta fija agregada, €STR, oro; los mixtos se reparten entre bolsa y bonos según su perfil) y da de alta los ETF que falten; sin benchmark propio se usa el MSCI World. La fila final de la cartera muestra debajo la del benchmark y el gráfico se compara con él. Lógica en `src/lib/funds/benchmark.ts` con pruebas.
- [x] **Creador de carteras (10 dic):** nueva pestaña Inversiones → Creador (`/inversiones/carteras`). **Tipos configurables** (`/carteras/tipos`): tipo y subtipo opcional, con orden, color y rentabilidad esperada; borrar un tipo con fondos obliga a elegir a cuál pasan. **Catálogo por ISIN**: alta uno a uno (valida la cifra de control), por lista pegada o importando Excel/CSV (`/carteras/importar`: lee todas las pestañas, saca el ISIN de cualquier celda o, si no hay, del enlace; el tipo sale de una celda o del nombre de la pestaña; vista previa con tipo por fila y en bloque) y exportación a CSV. Precios: Morningstar y, si no, Yahoo (cierres ajustados, en bolsa en euros o pasados a euros); nombre, gastos y categoría de Morningstar cuando los da. Histórico de 5 años compacto y métricas guardados en `funds` (se descargan por tandas al abrir la página y en el cron diario con el tiempo que sobre). Una tabla por tipo agrupada por subtipo, ordenable, con rentabilidad (media anual en 3A/5A), volatilidad, máxima caída, rent./vol. y gastos en **YTD · 12M · 1A (año natural anterior) · 3A · 5A**; clases de reparto avisadas. **Cartera**: «+» añade el fondo; peso editable, repartir igual (todos o por tipo), ajustar a 100 %; la fila final simula la cartera con los precios reales en dos modos (de una vez sin tocar / DCA mensual con TIR), con aviso si un fondo es más joven que el periodo; reparto por tipo con lo esperado frente a lo real, gráfico frente al MSCI World con el mismo dinero, comparación con tu cartera real (comprar/vender por ISIN) y aviso cuando el MSCI World cae ≥ 10 % desde su máximo. Carteras guardadas (`fund_portfolios`, `fund_portfolio_items`). Migración `fund_builder` aplicada. Cargado el Excel de Raúl (105 fondos, incluidos 10 sugeridos por Claude con nota); sus carteras de ejemplo se borraron a petición suya. Lógica en `src/lib/funds/` con pruebas.
- [x] **Inmuebles: ordenar y «sin ver» (3 dic):** la lista se ordena por cualquier columna. En la tabla, al tocar la cabecera (otra vez invierte; `aria-sort`); en las tarjetas, «Ordenar por» (puntos, ROI, bruta, cash flow, precio, €/m², clase, más recientes) con flecha para invertir. Al elegir columna se empieza por lo mejor (ROI alto, precio bajo…) y los que no tienen el dato van siempre al final. El orden va en la URL (`orden`, `dir`); sin elegir, el de siempre. Nuevo filtro «Solo sin ver» y pastilla «N sin ver» que lo activa. El aviso es más visible: punto y borde claro en la tarjeta, etiqueta «Sin ver» la primera y título en negrita; en la tabla, punto junto al número. Lógica en `src/lib/realestate/view.ts` (`SORTS`, `sortListings`, `isUnseen`) con pruebas. Arreglo móvil: las tarjetas ensanchaban la página (rejilla sin `minmax(0,1fr)`); ahora son más compactas en el móvil (las cuatro cifras en una fila con etiquetas cortas) y los filtros van en dos columnas.
- [x] **Riesgo de los fondos y precio al tocar el gráfico (2 dic):** Inversiones → Rentabilidad tiene «Tus fondos: rentabilidad y riesgo»: los fondos que tienes ahora, con el histórico de cada uno (no con tus compras), a 1, 3 y 5 años: rentabilidad media anual, volatilidad anualizada (según la frecuencia real de los cierres) y máxima caída con sus meses; el MSCI World arriba como referencia, ordenado por rentabilidad. Las acciones quedan fuera de la tabla, pero la ficha de cualquier posición (acción o fondo) tiene el mismo bloque «Rentabilidad y riesgo» (`/api/investments/risk`). Cierres de ~5 años guardados 6 h (`longCloses`); sin histórico suficiente sale «—». Cálculo en `src/lib/investments/risk.ts` con pruebas. En el gráfico de la ficha, al tocar o arrastrar (o pasar el ratón) se ve la fecha, el precio y la variación desde el inicio del periodo; con el teclado, las flechas recorren los días.
- [x] **Radar de inmuebles con los criterios del 26 nov:** el motor clasifica con renta conservadora por ROI con apalancamiento = (renta − intereses del año 1 con cuadro de amortización − gastos) ÷ (entrada + ITP): oportunidad ≥ 10 %, opción 8–9,9 %. La aportación (entrada + ITP ≤ 50.000 €) sustituye al capital propio como límite; la caja total va aparte. Cumplir exige además bruta ≥ 7 % y cash flow positivo también al 4,5 %. Precio máximo = el menor entre aportación y ROI 10 %. Revalorización 1/2/3 % (o la de la zona si la manda la tarea, campo `appreciation`) con ROI total informativo; ROI sin apalancamiento, renta necesaria para ROI 10 % y sensibilidades con tipo al 4,5 %. Supuestos por defecto alineados con la tarea (3,40 % a 25 años, 3.200 € de gastos fijos, vacancia ≈ 5 %, seguro 220 €) y criterios guardados en la BD (100–166.700 €, tope 170.000 €). Cuadra con las referencias de la tarea (La Roureda 8,4 % / 10,8 %, Pasteral 8,9 % / 11,2 %). El conector pide ahora siempre la renta conservadora y base (la mayoría de pisos del 26 nov llegaron sin renta).
- [x] **5 · Resto de pantallas:** Hoy en mosaico (agenda, patrimonio, inversiones con lo de hoy y el año, «Te queda este mes» con salario frente a gastos, próximos pagos, nutrición y una fila con cada tarea y sus nuevos). Cerebro y Ajustes con la misma cabecera que el resto; en Nutrición, «¿Cómo ha ido?» y las notas del plan lado a lado en escritorio. Extractos de 2026 conciliados en la BD (solo en la BD, nunca en el repo).
- [x] **Pagos recurrentes detectados:** Análisis → «Detectados en tus movimientos» agrupa por el comercio de los extractos del BBVA (lo que va tras el último «·», sin CIF, sufijos ni nombres de mes), mide si un pago sigue vivo contra el último movimiento conocido (no contra hoy, porque los extractos llegan con retraso), deja fuera los traspasos (p. ej. a MyInvestor) y permite «Añadir los N» de una vez.
- [x] **Tabla de Gastos:** filtros encima de la tabla (concepto, categoría, tipo y cuenta) que se aplican al cambiarlos y se guardan en la URL (se mantienen al cambiar de mes o página; las barras de «Por categoría» filtran aquí). Las filas se seleccionan tocándolas (Mayús + clic para un tramo, Espacio o Intro con el teclado) en lugar de con casillas; la misma tabla en Movimientos.
- [x] **Varios usuarios:** Ajustes → Usuarios (solo administradores, `private.admins`) invita emails de Google (`add_invite` / `remove_invite` / `list_invites` sobre `private.allowed_emails`). Entrar ya no pide permisos: el login solo pide nombre y email, y el acceso a calendario, hojas y Drive se da una vez con «Conectar Google» en Ajustes → Conexiones (offline + consent; «Reconectar» si Google lo caduca). Claves de IA por usuario en Conexiones (`user_api_keys`, cifradas con TOKEN_ENCRYPTION_KEY; se usan por petición con AsyncLocalStorage); las del servidor solo como respaldo para administradores. Textos de las MCP sin nombre propio.
- [x] **Arreglos (21 nov):** `task_call` fallaba en `context` (la columna `found` chocaba con la variable FOUND de plpgsql), y como `save_item` lo llama antes, ninguna tarea guardaba resultados; corregido. Las tareas con un campo «estado»/«lista» se ven agrupadas (Fondo value: Cartera y Vigilancia, con pastillas para filtrar). En el móvil las tablas ya no ensanchan la página (`Tile` con `min-w-0`) y la de movimientos se compacta: fecha y categoría bajo el concepto.
- [x] **Vistas propias (22 nov):** **Fondo value** (`/tareas/fondo-value`) con pestañas Cartera (hoy, precio de compra y rentabilidad, precio de salida, revalorización, EV y peso; resumen con medias), Vigilancia (hoy, entrada máxima y cuánto falta, salida y revalorización desde la entrada) y Ejecuciones; ficha por empresa con gráfico de un año (Yahoo, con líneas de compra, entrada, salida y bajista), escenarios con probabilidades, tesis, catalizador, riesgos, «sale si» y diario de notas. **Portátiles** (`/tareas/ofertas-portatiles`): Posibilidades (tarjetas con foto, especificaciones y precio; descartados aparte), En oferta (marcado por la tarea, bajo su referencia o bajada en la semana) y Ejecuciones; ficha con foto, especificaciones, precio de referencia e historial de precios. Las fotos son enlaces directos a la tienda (sin copiar ni optimizar: coste 0). Campos nuevos registrados en la BD (máx. 30 por tarea, migración `task_fields_30` aplicada, textos de 2.000, tipo `image`). Al abrir un resultado nuevo se marca como visto solo (también en la vista genérica). Prompts de las dos tareas programadas actualizados: el fondo manda todos los campos y el de portátiles busca también fuera de la lista (nuevos hallazgos) y guarda la foto. Configuración: desde Cowork. **Falta (Raúl):** sigue sin estar el conector del Cerebro en «Vigilar ofertas portátiles» y «Fondo value diario».

Lo de abajo es el histórico anterior al refactor; las secciones de Contenido, Gimnasio, IA y agentes ya no aplican.

## Histórico anterior al refactor

- **Fase:** 8 — Contenido
- **Última tarea hecha:** centro de agentes (`/ia/agentes`): fichas, tareas a varios agentes a la vez, tablero en directo, motores Gemini y Claude Code, aprobaciones
- **Cerebro (12 nov 2026):** hecho, ver «Cerebro» al final. Falta crear un token en `/cerebro` y conectar la primera IA.
- **Radar (16 nov 2026):** Inmuebles hecho (PR abierto), falta conectar la tarea de Cowork; después Trabajo. Ver «Radar» abajo.
- **Armario (17 nov 2026):** módulo mergeado: prendas con foto, probador con maniquí y carrusel 3D, outfits y estilista con IA. «Probar en mí» (imagen realista con Hugging Face) en PR abierto; falta `HF_TOKEN` en Vercel y probarlo todo con fotos reales. Ver «Armario» abajo.
- **Plataforma de agentes (16 nov 2026):** plan completo escrito (6 fases, 47 pasos), pendiente del «adelante» de Raúl para empezar la fase 1. Ver «Plataforma de agentes» abajo.
- **Siguiente tarea (11 nov 2026):** «Estudio local» fase 1 hecha en código (ver la sección de la fase 8); migración aplicada; falta desplegar, crear la clave del PC y probar un vídeo real. Fase 2 (Remotion) hecha en la rama `estudio-local-fase-2` (PR #24, encima del #23). **Cambio de enfoque (11 nov 2026):** los vídeos 100 % automáticos (stock + voz IA) difícilmente se harán virales; el estudio pasa a ser sobre todo un editor de las grabaciones de Raúl (sus clips y sus datos reales, p. ej. Hevy), sin quitar la generación automática. Hecho en la rama `estudio-de-video`: la sección se llama **«Estudio de vídeo»** (antes «VoiceStudio», que era un malentendido: VoiceStudio es el programa de voz del PC) y el código está reorganizado. Siguiente: subir clips propios desde el móvil. Después fase 3 (Concat). Antes: verificar la fase 8 con los pasos manuales hechos (primer vídeo real del estudio). Después fase 9 (seguridad, rendimiento, copias, APK). Pendientes sueltos: verificación de la fase 7 (3 tareas a la vez) y del cerebro.

## Fase 0 — Cimientos

- [x] Proyecto Next.js + TypeScript + Tailwind
- [x] ESLint, Prettier, Vitest y Playwright configurados
- [x] Supabase (proyecto existente, eu-west-1) y variables de entorno locales
- [x] Skills de diseño en `.claude/skills/` fijadas a commit
- [x] `DESIGN.md` con tokens y lista de prohibidos
- [x] Workflow de CI (lint + typecheck + tests + build + e2e)
- [x] Repo en GitHub (DjRaulito/personal-dashboard) y primer push
- [x] Proyecto en Vercel enlazado al repo y primer despliegue
- [x] Verificación: URL pública carga y CI en verde

## Fase 1 — Acceso, estructura y calendario

- [x] Migración `core_profiles_integrations`: `profiles` e `integrations` con RLS, lista blanca en `private.allowed_emails` y trigger de alta (aplicada en Supabase)
- [x] Migración `revoke_rls_auto_enable` (aviso de seguridad del linter)
- [x] Email autorizado insertado en `private.allowed_emails` (por SQL, no en el repo)
- [x] Login solo con Google (`/login`, `/auth/callback`, `/auth/signout`) y middleware que protege todas las rutas
- [x] Layout con menú lateral (escritorio) e inferior (móvil): Inicio, Finanzas, Calendario, Contenido, Gimnasio, Nutrición, Ajustes
- [x] Pantalla de Ajustes (nombre, moneda, estado de conexiones, cerrar sesión)
- [x] Google Calendar: vistas hoy / semana / mes (refresh token cifrado con AES-256-GCM en `integrations`)
- [x] Portada con widget de agenda (hoy y mañana) y widgets vacíos de cada módulo
- [x] Configurar Google OAuth: cliente en Google Cloud, proveedor Google en Supabase, URLs de redirección y variables en Vercel
- [ ] Desactivar el registro público en Supabase Auth después del primer login
- [ ] ~~Capacitor + APK de prueba~~ → movido a la fase 9 (la APK va al final)
- [ ] Verificación: entras con Google en web y APK y ves tu agenda real (web hecha el 9 nov 2026: perfil e integración de Google creados; falta APK)

### Pasos manuales pendientes (los hace Raúl)

1. Google Cloud → nuevo proyecto → activar **Google Calendar API** → pantalla de consentimiento (externa, publicada en "Producción") con el permiso `calendar.readonly`.
2. Crear un **cliente OAuth (aplicación web)** con URI de redirección `https://dejqzehannvboctoflxp.supabase.co/auth/v1/callback`.
3. Supabase → Authentication → Providers → Google: pegar Client ID y Secret.
4. Supabase → Authentication → URL Configuration: Site URL = URL de Vercel; Redirect URLs = `https://<url-vercel>/auth/callback` y `http://localhost:3000/auth/callback`.
5. Vercel (y `.env.local`): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY` (`openssl rand -base64 32`). Redesplegar.
6. Tras el primer login correcto: Supabase → Authentication → Sign In / Providers → desactivar "Allow new users to sign up".

## Orden de fases (revisado el 9 nov 2026)

0 Cimientos · 1 Acceso y calendario · 2 Finanzas: núcleo · 3 Finanzas: patrimonio, inversiones y métricas · 4 Gimnasio · 5 Nutrición · 6 IA, cruces y extras · 7 Agentes · 8 Contenido · 9 APK final y pulido.
Contenido y la APK pasan al final porque ahora mismo no se van a usar.

## Fase 2 — Finanzas: núcleo

- [x] Migración `finance_core`: accounts, categories (set inicial en español), transactions (anti-duplicados), rules (54 reglas iniciales) e import_profiles, con RLS (aplicada)
- [x] Funciones SQL de resumen: saldos, cashflow mensual, gasto por categoría y patrimonio por mes
- [x] Lógica pura: importes en céntimos, parser de extractos, mapeo por banco, huella anti-duplicados, motor de reglas
- [x] Pantallas: resumen con gráficas, cuentas, movimientos (filtros, búsqueda, edición masiva), importador, categorías y reglas
- [x] Portada: patrimonio neto y gasto del mes con datos reales
- [x] Pasar `web-design-guidelines` antes de cerrar la fase (hecho junto con la fase 3)
- [ ] Verificación: importas un extracto real y el 80 % queda categorizado solo

## Fase 3 — Finanzas: patrimonio, inversiones y métricas (rediseño pedido el 9 nov 2026)

Estructura nueva de Finanzas:

- **Patrimonio:** total (cuentas + inversiones + planes), evolución y reparto.
- **Inversiones:** posiciones, valor, coste, plusvalías latentes y realizadas; rentabilidad 1D, 1S, 1M, 3M, YTD, 1A, 3A, 5A y desde el inicio (en % y en €); ganancias/pérdidas diarias; operaciones; exportar a Investing.
- **Gastos:** vista mes a mes (total, por categoría, lista con añadir/editar/borrar) e importación de extractos.
- **Métricas:** tasa de ahorro, gasto medio, aportaciones vs. rentabilidad, etc.
- **Ajustes:** cuentas, categorías y reglas.

Fuentes: carga inicial con la exportación de la cartera de Investing + operaciones de MyInvestor y MEXEM desde 2024. Después la app lleva el seguimiento y exporta a Investing. Los precios se actualizan al abrir Inversiones (sin cron ni clave de servicio).

- [x] Recibir exportaciones (Investing, órdenes de fondos y operaciones de valores de MyInvestor, información fiscal); no se suben al repo
- [x] Migración `investments`: assets, investment_operations, asset_prices, fx_rates con RLS (aplicada)
- [x] Importadores: Investing (lotes), MyInvestor fondos (sentido deducido) y valores; conciliación probada con los datos reales (16/16 posiciones cuadran)
- [x] Importador de MEXEM (historial de transacciones CSV de IBKR)
- [x] Corrección: contrasplits con precios ajustados de Yahoo (Amper inflaba 2025) y búsqueda de símbolos que sí tengan precios
- [x] Alta manual de activos (plan de pensiones Caser con valor liquidativo a mano)
- [x] Precios (Yahoo) y tipos de cambio (BCE) al abrir Inversiones, con relleno histórico; verificado desde Vercel
- [x] Motor: FIFO, plusvalías, serie diaria, TWR 1D/1S/1M/3M/YTD/1A/3A/5A/Total, P/G diario
- [x] Pantallas: Patrimonio, Inversiones (+ operaciones, ficha de activo, importar), Gastos mes a mes, Métricas, Ajustes
- [x] Exportar a Investing (CSV de lotes abiertos)
- [x] Verificación con la cartera real en producción (precios al día en todas las posiciones abiertas el 9 nov 2026)
- [x] Migración `budgets_goals_recurring`: budgets, savings_goals y recurring_payments con RLS (aplicada)
- [x] Pestaña Plan: presupuestos por categoría con aviso de ritmo, huchas (saldo de cuenta o a mano, aportación mensual necesaria) y pagos recurrentes (vencimientos, se dan por pagados al aparecer el cargo, detección en los movimientos)
- [x] Portada: widget "Próximos pagos" (14 días)
- [x] Pasar `web-design-guidelines` a Finanzas antes de cerrar la fase

## Fase 4 — Gimnasio (Hevy)

- [x] Migración `gym`: gym_exercises (grupo muscular editable), gym_workouts (origen csv/api), gym_sets y body_measurements, con RLS (aplicada)
- [x] Lector del CSV de Hevy (fechas en hora local, kg/lb, km/millas, tipos de serie, ejercicios repetidos) y reimportación sin duplicados
- [x] Grupo muscular deducido del nombre (español e inglés), probado con los nombres reales de Raúl
- [x] Resumen: entrenos del mes, racha de semanas, calendario de 20 semanas, entrenos por semana, series por grupo muscular
- [x] Detalle de entreno, lista de ejercicios con récords (1RM estimado, peso máximo, mejor serie) y ficha con gráfico de progreso
- [x] Medidas corporales y peso con gráfico
- [x] Portada: widget "Último entreno"
- [x] Verificación: CSV real importado (642 entrenos, 13 549 series, 160 ejercicios); Raúl confirma que funciona
- [ ] Con Hevy Pro (opcional): API key cifrada, sincronización inicial y diaria

## Fase 5 — Nutrición

- [x] Migraciones `nutrition` y `nutrition_cooked_factor`: alimentos (macros/100 g, unidades, versión cocida con factor), plan → comidas → grupos → opciones, registro diario, checklist de comidas, cheat meals y revisiones; perímetros nuevos en body_measurements. Todo con RLS (aplicadas)
- [x] Calculadora de raciones: equivalencias del plan, mezcla de alimentos, cocidos convertidos a crudo (arroz ÷ 2,5, pasta ÷ 2…), comparación por macro principal para alimentos fuera de la lista; lo que falta en cada opción
- [x] Hoy: checklist por comida (hecha, comí menos, comí más, saltada, cheat), calculadora en directo y resumen del día
- [x] IA gratuita (Gemini, respaldo Groq): propuestas de comida que cuadran lo que falta (la IA elige alimentos y reparto; los gramos los calcula la app), estimación de cheat meals y de macros de alimentos nuevos
- [x] Cheat meals por periodo entre revisiones; revisiones con peso, perímetros, valoración, notas, % de comidas según el plan
- [x] Plan editable (comidas, grupos, opciones) y alimentos editables; catálogo básico de alimentos
- [x] Pantalla Plan simplificada: se lee como el documento de la nutricionista (opciones en chips, totales del día) y la edición va aparte en «Editar plan»; los grupos se crean por tipo, sin nombres ni tipos que editar
- [x] Carga inicial (solo en la BD, no en el repo): plan de sept. 2026 de la nutricionista y hoja de control desde dic. 2024 (42 revisiones)
- [x] Portada: widget "Nutrición de hoy"
- [x] Configurar `GEMINI_API_KEY` en Vercel (lo hace Raúl)
- [x] Nutrición v2 (17 nov 2026), pestañas: Plan · Calculadora · Chef · Revisiones · Alimentos · Cheat meals · Compra
  - Plan: solo kcal, macros y notas, más el checklist del día (hecha, menos, más, saltada, cheat). Ya no se apuntan gramos: `nutrition_logs` se queda con sus datos pero sin pantalla. Las comidas y raciones se editan en `/nutricion/plan`
  - Calculadora de porciones: eliges comida y grupo, apuntas lo que llevas (g o unidades, cocido o crudo) y dice cuánto falta de cada alimento. No guarda nada
  - Calculadora libre (23 dic 2026), `?modo=libre`: por comida y macro (P, C, G) marcas qué raciones juntas en esta comida (entera o media) o si ya se comió; las hechas hoy en el checklist salen como comidas. Un marcador fijo arriba va bajando lo que falta según añades alimentos y, al tocar un número, dice de qué comidas sale y qué lo cubre. Propone con qué cerrar cada macro con alimentos del plan. Cuentas en `src/lib/nutrition/free.ts` (con tests). No guarda nada
  - Chef con IA: platos para una comida; cada macro en un alimento o repartido en 2-3, con alimentos obligatorios por grupo. Los gramos los calcula la app
  - Revisiones: botón «Actualizar» que relee la hoja de control de la nutricionista (Google Sheets, permiso `spreadsheets.readonly`); gráfico de una medida a elegir. El id de la hoja vive en `nutrition_settings`, no en el repo
  - Alimentos: macros por 100 g en columnas, búsqueda, filtro por macro principal y por apartado, orden, vista en lista o por apartados (`nutrition_foods.category`)
  - Compra: eliges qué opciones comes y cuántos días; calcula kg y € por alimento a la semana y al mes (`nutrition_shopping_picks`, `nutrition_foods.price_cents_per_kg`, precios estimables con IA)
  - Migración `nutrition_refactor` aplicada
- [ ] Raúl: activar «Google Sheets API» en el proyecto de Google Cloud y cerrar sesión y volver a entrar para dar el permiso nuevo; luego probar «Actualizar» en Revisiones
- [ ] Verificación: unos días usando la nutrición nueva con el plan real

## Fase 6 — IA, cruces y extras

- [x] Asistente (`/ia`): chat con Gemini (respaldo Groq) que consulta tus datos con herramientas de solo lectura (finanzas, patrimonio, presupuestos, gimnasio, ejercicios, nutrición, cuerpo y revisiones, agenda); historial solo en la pestaña
- [x] Navegación: «IA» en el menú; Contenido se oculta en móvil hasta la fase 8
- [x] Fotos: leer un ticket rellena un movimiento nuevo (comercio, fecha, total, categoría); foto del plato estima kcal y macros del cheat meal. La foto se reduce en el navegador
- [x] Portada: «Tu semana» (gasto, entrenos y series, % dieta, peso) con comentario de la IA guardado en `ai_weekly_summaries` (migración aplicada, con RLS)
- [x] Cruces (`/ia/cruces`): peso frente a series semanales, días de entreno frente a descanso (dieta y kcal) y gasto en comida frente a la dieta
- [ ] Verificación: Raúl usa el asistente y las fotos con datos reales
- [x] Registro de comidas rápido (pedido el 10 nov 2026): chips de un toque por grupo con las opciones del plan (apunta lo que falta; la comida se marca hecha sola al completarse), «Igual que ayer» por comida, «Copiar ayer» y «Las que faltan, según el plan» para el día, «Describir o foto» (la IA lo pasa a alimentos y gramos y se confirma con un toque); la calculadora de gramos queda plegada en «Ajustar gramos»

## Fase 7 — Agentes

- [x] Migración `agents`: agents, agent_tasks, agent_runs, agent_logs y agent_actions con RLS y Realtime (aplicada)
- [x] Pantalla de agentes (`/ia/agentes`): crear y editar (nombre, rol, instrucciones, motor, herramientas permitidas, pasos máximos, activo) y cinco agentes de partida (analista financiero, coach de gym y nutrición, guionista, desarrollador, investigador)
- [x] Motor Gemini: corre en la app (después de responder, con `after`) con las herramientas de solo lectura del asistente y dos herramientas de propuesta (presupuesto y aportación a hucha)
- [x] Motor Claude Code: la app lanza el workflow `agent.yml` (GitHub Actions) con la suscripción de Raúl, consulta su estado y descarga el resultado; si cambia código, deja una rama y propone abrir el PR
- [x] Una tarea a varios agentes a la vez, cola con límite de 3 en marcha, tablero en directo (Supabase Realtime) con registro y resultado de cada agente; cancelar ejecuciones
- [x] Aprobación humana: las acciones con efecto (presupuesto, hucha, abrir PR) esperan a que Raúl las apruebe
- [ ] Verificación: lanzas 3 tareas a 3 agentes a la vez y las tres terminan con su resultado visible

### Pasos manuales pendientes para Claude Code (los hace Raúl)

1. En tu ordenador: `claude setup-token` y guardar el token como secreto `CLAUDE_CODE_OAUTH_TOKEN` en GitHub (Settings → Secrets and variables → Actions).
2. GitHub → Settings → Developer settings → token fine-grained solo para este repo con permisos **Actions**, **Contents** y **Pull requests** en lectura y escritura.
3. Vercel: variable `GITHUB_AGENT_TOKEN` con ese token (y `GITHUB_AGENT_REPO=DjRaulito/personal-dashboard` si no se detecta solo). Redesplegar.
4. Ojo: el repo es público, así que las tareas de Claude Code y sus registros se ven en GitHub. Nada de datos personales en ellas.

### Ideas apuntadas

- [x] Investigar un VPS gratuito para un agente «cerebro» (hecho el 10 nov 2026). Conclusiones:
  - Hermes Agent (Nous Research, MIT) corre en Linux ARM64 con 1-2 GB de RAM si el modelo es externo (Gemini por endpoint compatible con OpenAI, OpenRouter gratis…). Su memoria es suya (MEMORY.md ~2.200 caracteres, USER.md, historial en SQLite) y `hermes mcp-serve` expone mensajería, no memoria (petición abierta en el repo). No sirve tal cual como memoria compartida para otras IAs.
  - Oracle Always Free: Ampere A1 recortado a 2 OCPU y 12 GB (desde el 18 ago 2026); pide tarjeta, a veces no hay capacidad y reclama instancias ociosas (<20 % de CPU, red y memoria en el percentil 95 durante 7 días). Google Cloud e2-micro: 1 GB, solo regiones de EE. UU., gratis para siempre. AWS: solo 12 meses (descartado).
  - Propuesta: el «cerebro» como servidor MCP remoto dentro de este dashboard (tabla en Supabase con RLS + endpoint MCP en Vercel con token; herramientas recordar / buscar / olvidar / olvidar todo; pantalla para ver y borrar al momento). Coste 0 €, sin VPS. Hermes en Oracle queda como extra opcional: agente 24/7 por Telegram que usa ese mismo cerebro como cliente MCP
- [ ] **Cuando la app esté acabada (pedido el 10 nov 2026):** en Ajustes, que cada usuario pueda añadir sus propias claves y tokens (Gemini, Groq, Mistral, OpenRouter, Cerebras, Pixabay, Pexels, Pollinations, GitHub, Google…), para que personas externas usen las suyas sin gastar las de Raúl. Idea: tabla `user_api_keys` con `user_id` + RLS, valores cifrados con `TOKEN_ENCRYPTION_KEY` (nunca se devuelven al navegador, solo «configurada» y los últimos 4 caracteres), botón «Probar» por clave, y la app usa primero la clave del usuario y, si no tiene, ninguna (las de Vercel quedan solo para Raúl). El worker del estudio recibiría las claves del usuario por la RPC, no por secretos del repo.

## Fase 8 — Contenido (+ estudio de vídeo, antes «VoiceStudio», pedido el 10 nov 2026)

- [x] Migraciones `content` (content_pieces, content_metrics, content_piece_transactions) y `studio` (studio_settings, video_jobs, `studio_worker`, bucket privado `studio`) con RLS (aplicadas)
- [x] Banco de ideas (`/contenido/ideas`) con formato, prioridad, etiquetas y plataformas
- [x] Tablero kanban (`/contenido`): Idea → Guion → Grabación → Edición → Programado → Publicado, arrastrar y soltar y botones ← → (móvil y teclado)
- [x] Ficha de pieza: guion (con botón «Escribir con IA»), notas, enlaces, fecha y enlace de publicación
- [x] Calendario editorial (`/contenido/calendario`) y envío de la fecha a Google Calendar (crea, mueve y borra el evento)
- [x] Métricas manuales por plataforma (última foto acumulada) e ingresos de Finanzas enlazados a cada pieza (`/contenido/metricas`)
- [x] VoiceStudio (`/contenido/estudio`): idea o tema → guion (Gemini, escenas con búsqueda de plano) → clips de Pexels → voz IA (Kokoro) o tu voz clonada (Chatterbox) → subtítulos palabra a palabra (faster-whisper) → montaje con ffmpeg en GitHub Actions (`studio.yml`) → vídeo y miniatura en tu Google Drive (carpeta VoiceStudio) → aprobar (la pieza pasa a «Programado») o descartar. Shorts 9:16 y largos 16:9, progreso en directo, revisión opcional del guion
- [x] VoiceStudio «editor viral»: la IA escribe gancho, rótulo y emoji por escena y el tono de la música; plano de cada escena = clip de Pexels → imagen IA (Pollinations, animada con zoom; necesita el secreto opcional `POLLINATIONS_API_KEY`, sin clave Pollinations responde 402) → fondo animado generado (luces y partículas); golpe de zoom y destello en cada corte, etalonaje y viñeta; rótulos que saltan con emojis (Twemoji), subtítulos con la palabra activa en color y con salto, barra de progreso, música generada (agachada bajo la voz) y efectos de sonido (whoosh y pop); miniatura con el gancho. Editable al revisar el guion. Pruebas: `studio/test_fx.py`.
- [x] Arreglo: «claim» y «fail» del worker fallaban sin numpy (fx se importa solo al montar).
- [x] IA con cadena de respaldos gratuitos (`src/lib/ai/llm.ts`): Gemini → Groq → Mistral → OpenRouter (modelos `:free`, elegidos en vivo) → Cerebras; se usan los que tengan clave, `AI_PROVIDERS` cambia el orden y cada proveedor que falla por cuota o caída descansa 90 s. Clips de stock: Pixabay (`PIXABAY_API_KEY`) y Pexels si hay clave (`src/lib/studio/stock.ts`), prefiriendo la orientación del vídeo.
- [x] VoiceStudio más profesional (pedido el 10 nov 2026):
  - **Voz clonada en español de España** (rehecho el 11 nov 2026: el clonador de texto a voz seguía sonando latinoamericano): Kokoro lee el texto en castellano (espeak «es», /θ/) y el conversor de voz de Chatterbox (`ChatterboxVC`) le pone tu timbre a partir de la muestra limpiada (sin silencios largos, sin ruido grave y con el volumen igualado). La voz base (masculina/femenina) se elige también en modo «tu voz». Con `STUDIO_CLONE_ENGINE=tts` se vuelve al clonador de texto a voz (afinado `es-es`, con V3 de reserva).
  - **Nitidez:** cada clip se elige según lo que necesita el formato (un clip horizontal en un short necesita 4K). Se descartan los que habría que ampliar más de 1,4×, y esa escena pasa a imagen IA, que con clave se pide a la resolución final. El zoom ya no reescala hacia arriba en cada fotograma, y la exportación sale con más calidad (CRF 18, hasta 12 Mb/s).
  - **Relevancia:** la IA escribe 3 búsquedas por escena, de la más concreta a la más general (`a | b | c`), y se prueban en orden.
  - **Estilo limpio:** titulares editoriales (Montserrat ExtraBold blanco, barra fina de color, sombra y halo suaves) que entran con un fundido y una subida corta. Fuera emojis, destellos, pastillas inclinadas y rebotes. Subtítulos sin salto ni mayúsculas, barra de progreso fina y efectos de sonido más bajos.
- [x] Piloto automático: `studio-autopilot.yml` avisa cada mañana a `/api/studio/autopilot`; los días elegidos convierte la idea de más prioridad en vídeo (sin sesión, con la clave del estudio)
- [x] Demo del montaje probada en GitHub Actions (10 nov 2026): voz IA 23 s de vídeo en 47 s; voz clonada ~4 min para 15 s (7 GB de RAM; cabe en el runner gratuito). Se relanza con «Run workflow» → job_id `demo`
- [ ] Verificación: creas una idea y la llevas hasta «Publicado» con su fecha en el calendario
- [ ] Verificación VoiceStudio: un vídeo generado de principio a fin sin tocar nada

### Estudio local (decidido el 11 nov 2026, punto de reanudación)

La voz convertida (Kokoro + ChatterboxVC) no convence: sigue sin sonar de España. Decisión: el generador de vídeos pasa al PC de Raúl; la app no cambia.

- **Qué se queda igual:** la web (Vercel), Supabase, la cola `video_jobs` y la pantalla `/contenido/estudio`. El estudio sigue en el dashboard.
- **Qué cambia:** un worker local (en `studio/`, mismo repo) lee la cola de Supabase, genera el vídeo y lo sube igual que `studio.yml`. GitHub Actions queda de respaldo con la voz actual cuando el PC esté apagado.
- **Piezas locales:**
  1. **VoiceStudio** (app de Raúl ya instalada, motor OmniVoice): tiene **API** y **MCP** cuando está arrancada. El worker usa la API; el MCP es para probar voces desde Claude Code. Licencia de los pesos de OmniVoice: CC-BY-NC (uso no comercial).
  2. **Remotion**: títulos, subtítulos y animaciones en React, renderizados como capas. Gratis para particulares.
  3. **Concat** (github.com/jub0t/Concat, editor libre tipo CapCut, Rust, AGPL, beta 0.2.x): tiene MCP (`concat --mcp`) y API JSON-RPC. Monta la línea de tiempo (clips, voz, capas de Remotion, música) y exporta; Raúl puede abrir el proyecto y retocar a mano. Pendiente comprobar si exporta sin ventana. ffmpeg queda de reserva si falla.
- **Datos del PC (11 nov 2026):** Windows 11, RTX 4070 SUPER (12 GB), 32 GB de RAM. VoiceStudio 0.5.7 (OmniVoice en CUDA) con API en `http://127.0.0.1:3900` (OpenAPI en `/openapi.json`, sin clave desde localhost; `POST /generate` multipart → WAV 24 kHz). Perfil de voz de Raúl: «test». Trae su `uv.exe` y un Python 3.11, que usa `studio\local.ps1`. ffmpeg instalado con winget (Gyan.FFmpeg).
- **Plan en PR por fases:** (1) worker local + voz de VoiceStudio, (2) Remotion, (3) montaje y proyecto editable en Concat.
- [x] **Fase 1 (código):** migración `studio_local_worker` (clave propia del PC `local_token_hash`, `local_worker_seen_at`/`info`, `video_jobs.worker`; acciones `heartbeat` y `next` en `studio_worker`; `claim`/`fail` no pisan un trabajo del otro equipo). `studio/local.py` + `studio/local.ps1`: con VoiceStudio abierto avisa cada 20 s y reclama el siguiente vídeo; voz por la API de VoiceStudio (`tts.VoiceStudioVoice`: «tu voz» = último perfil propio o `VOICESTUDIO_PROFILE`; «voz IA» = voz diseñada con etiquetas de OmniVoice), Whisper «small», copia en `Vídeos\Estudio`. La app no lanza GitHub si el PC avisó hace <90 s; si no lo coge en 3 min pasa a GitHub, y si el PC calla 20 min a mitad de montaje se marca fallido. Ajustes del estudio: ficha «Tu PC» (estado y «Crear la clave del PC»). Rutas de ffmpeg arregladas para Windows. Demo en el PC: 27,5 s de vídeo con tu voz en 48 s. Pruebas: `studio/test_local.py`, `src/lib/studio/local.test.ts`.
- [x] Migración `studio_local_worker` aplicada en Supabase (11 nov 2026). Ojo en PL/pgSQL: un `case … then … end` dentro de la condición de un `if` corta el `if` en el primer `then` (por eso `v_me`).
- [ ] Ajustes del VoiceStudio → «Tu PC» → «Crear la clave del PC» y pegar `STUDIO_LOCAL_TOKEN=…` en `.env.local`; arrancar `.\studio\local.ps1` con VoiceStudio abierto; un vídeo real de principio a fin.
- [x] **Fase 2 (Remotion, rama `estudio-local-fase-2`):** `studio/remotion` (Remotion 4.0.537, React 19, dependencias aparte con su package-lock) con la composición `Video`: transición distinta en cada corte (círculo, barrido, zoom con desenfoque, subida), gancho con palabras que saltan y la clave sobre banda de color, titular por escena con barra que se dibuja y palabras escalonadas, subtítulos por golpes de 1-3 palabras con la activa en color, viñeta y barra de progreso. `studio/motion.py` arma las props y lanza el render (sin audio, 10 Mb/s); `render.mux_audio` pone voz, música y efectos. En el PC está activo por defecto (`STUDIO_RENDERER=remotion`); si Remotion falla, vuelve al montaje clásico. En Windows, el proxy de vídeo de Remotion busca `localhost` en IPv6: se fija un puerto libre con `--ipv4` y los planos se piden a 127.0.0.1 (`mediaBase`). Demo: 27 s de vídeo en ~80 s, 35 MB. La demo busca clips en Pixabay si hay `PIXABAY_API_KEY` en `.env.local`.
- [x] Demo con clips reales de Pixabay (solo vídeo real, `video_type=film`): 28 s de vídeo en ~70 s, 35 MB. ffmpeg 9.0.2 de Windows se cae (0xC0000005) con el zoom fotograma a fotograma (`scale` con `eval=frame`) en algunos clips: con Remotion el zoom lo hace Remotion (`Push`) y ffmpeg solo recorta y da color; en el montaje clásico, si el zoom falla se repite sin zoom.
- [x] Relevancia de los clips (`src/lib/studio/pick.ts`): al escribir el guion se buscan hasta 6 candidatos por escena juntando las dos primeras búsquedas alternativas, ordenados por etiquetas que coinciden con la búsqueda (y, a igualdad, orientación). Se descartan los vídeos de Pixabay hechos con IA (suelen ser 3D) y los de baja calidad. Después la IA de visión (Gemini, en llamadas de hasta 24 miniaturas) mira las miniaturas y elige por escena los planos que muestran lo que dice la voz. Si ninguno encaja, la escena pasa a imagen IA; si la IA falla, se usan los primeros candidatos. Vale para el PC y para GitHub. `askJson` admite ahora varias imágenes. La demo de Python aplica los mismos filtros y el mismo orden (sin IA), y `local.py demo clone guion.json` monta un guion con clips ya elegidos.
- [ ] Probar la elección con IA con un vídeo real (la demo local necesita `GEMINI_API_KEY` en `.env.local`).
- [ ] Ajustar el estilo con Raúl tras ver la demo.
- Nota: el Node local (22.12) no corre Vitest 5 (undici); usar `npx -y node@22 node_modules/vitest/vitest.mjs run` o actualizar Node.
- Las claves del worker local van en `.env.local` (nunca al repo).

- [x] **Renombrado y reorganización (rama `estudio-de-video`):** la sección se llama «Estudio de vídeo» (pestaña «Estudio»); «VoiceStudio» queda solo para el programa de voz del PC. La carpeta de Drive pasa a «Estudio de vídeo» (la antigua «VoiceStudio» se renombra sola al montar el siguiente vídeo). Acciones del servidor separadas en `estudio/actions/{videos,settings,shared}.ts`; los componentes de ajustes en `components/studio/{workers,voice-sample,settings-form}.tsx`; la búsqueda y la elección de clips en `lib/studio/clips/`. Ajustes reordenados: puesta a punto y «Dónde se montan los vídeos» (tu PC y GitHub de respaldo) a la izquierda; tu voz, voz IA y piloto automático a la derecha.
- [ ] Siguiente: subir clips propios (móvil) y montar con ellos en vez de stock.

### Pasos manuales pendientes para Contenido (los hace Raúl)

1. Google Cloud (proyecto del login) → **APIs y servicios → Biblioteca**: activar **Google Drive API** (Calendar ya está).
2. **Pantalla de consentimiento → Acceso a datos**: añadir los permisos `calendar.events` y `drive.file`.
3. En el dashboard: cerrar sesión y volver a entrar con Google, y aceptar los permisos nuevos (escribir en el calendario y guardar los vídeos en tu Drive; la app solo ve los archivos que crea ella).
4. VoiceStudio: el token `GITHUB_AGENT_TOKEN` (paso 2 de los agentes de Claude Code) con un permiso más: **Secrets** de lectura y escritura. Después, en Ajustes del estudio, «Crear la clave» (se guarda sola en GitHub).
5. ~~Clips de stock e imágenes IA~~: hecho, `PIXABAY_API_KEY` en Vercel y `POLLINATIONS_API_KEY` en GitHub Secrets (Pexels ya no da claves nuevas).
6. Ojo: GitHub desactiva los workflows programados de repos públicos tras 60 días sin actividad; si el piloto deja de funcionar, reactívalo en la pestaña Actions.

## Radar: inmuebles y trabajo (pedido el 16 nov 2026)

Las tareas programadas de Cowork buscan y guardan **datos** en el dashboard con un conector MCP; la web los recuerda y **hace las cuentas**. Así no hay informes de texto interminables, el historial es real y los números no dependen de la IA.

- [x] **Inmuebles** (`/finanzas/inmuebles`, pestaña de Finanzas): inversión para alquiler de larga duración.
  - Migración `properties` (aplicada): `property_settings`, `property_listings` (única por URL sin parámetros), `property_price_history`, `property_runs`, todo con `user_id` y RLS. `property_call` (SECURITY DEFINER) es el único acceso sin sesión y valida un token del cerebro (`brain_tokens`).
  - Conector: el del cerebro (`/api/brain/mcp`, `src/lib/mcp/dashboard.ts`) ofrece también las herramientas de inmuebles con el mismo token; `/api/inmuebles/mcp` queda como dirección propia. Herramientas (`?token=` o Bearer): `get_search_context`, `save_listing`, `mark_removed`, `save_run_summary`. La entrada se valida con Zod (`src/lib/realestate/schemas.ts`); la IA manda euros y se guardan céntimos. JSON-RPC compartido con el cerebro en `src/lib/mcp/jsonrpc.ts`.
  - Motor (`src/lib/realestate/engine.ts`, con tests): ITP, gastos de compra, reforma con imprevistos, hipoteca al 80 % y al 70 %, cuota, gastos operativos (vacancia, comunidad, IBI, seguros, mantenimiento, gestión, impago), rentabilidad bruta y neta, cash flow, cash-on-cash, renta limitada por el tope legal, renta necesaria para el 8 % y el 10 %, precio máximo (por rentabilidad, capital y cash flow), sensibilidades, puntuación 0–100 con pesos editables y veredicto.
  - Pantallas: resumen (mejor oportunidad, cuántos cumplen, nuevos, rebajas, última búsqueda), tarjetas o tabla con filtros, ficha completa (veredicto, escenarios, capital, financiación, gastos, sensibilidades, origen de cada dato, comparables, documentos a pedir, historial de precio, tu decisión y notas) y «Criterios y conexión» (criterios, supuestos, pesos, cómo conectar y el texto nuevo de la tarea con botón de copiar).
  - Criterios iniciales de Raúl cargados en su fila de `property_settings` (no en el código).
- [ ] Paso manual (Raúl): en la tarea «Cazador diario de pisos», activar el conector del cerebro (ya existente) y cambiar el texto de la tarea «Cazador diario de pisos» por el de la pantalla de criterios. Verificar con la primera ejecución.
- [ ] **Trabajo** (`/trabajo`): ofertas con modalidad y días de teletrabajo, tablero de candidaturas, CV base privado y candidatura opcional (carta y CV adaptado en Drive). Mismo patrón de conector.

## Plataforma de agentes (plan del 16 nov 2026, sin empezar)

Raúl quiere un equipo de agentes que él crea y al que delega tareas para que las resuelvan solos y vuelvan con un resultado, con un coordinador que reparte el trabajo cuando hace falta. El plan detallado (arquitectura, diagramas y los 47 pasos con su comprobación) está en un documento privado de Claude que tiene Raúl; aquí queda el resumen para retomarlo.

Decisiones tomadas:

- Claude corre fuera de la web con la suscripción de Raúl (Claude Code sin interfaz, `claude -p`) y entra a los datos por el conector MCP. Coste 0 €. La API de pago queda como opción aparte.
- **Interruptor de runner:** GitHub por defecto y el PC de Raúl como alternativa, en tres niveles (ajuste general, ficha del agente, tarea).
- **Sin repo privado por ahora:** el runner de GitHub corre en este repo público con cuatro protecciones: el workflow solo recibe el id de la ejecución; la clave del runner es un secreto de GitHub; la salida de Claude Code no se imprime ni se sube; los agentes con datos no tienen terminal ni escritura y el workflow es de solo lectura. Los agentes de código siguen por `agent.yml` (rama y PR) y no pueden tener permisos de datos.
- Jerarquía de un nivel (coordinador y especialistas), con los subagentes de Claude Code.
- Supuestos sin confirmar por Raúl: sesión corta firmada por la pasarela (exige un secreto nuevo en Vercel; el paso 1.2 lo prueba y, si falla, se sigue con funciones SQL) y equipos que navegan y leen datos privados permitidos solo con un permiso explícito en la ficha.

Fases (una rama y un PR por fase):

- [ ] **Fase 1 · Herramientas y permisos (8 pasos):** `scopes` y caducidad en `brain_tokens`, tabla `agent_tool_calls`, prueba de la sesión corta, registro único en `src/lib/platform/tools` (fusiona `ai/tools.ts`, `brain/mcp.ts` y `realestate/mcp.ts`), adaptadores a MCP y a la IA gratuita, pasarela `src/lib/platform/gateway.ts` con ruta `/api/mcp` (las antiguas siguen), pantalla de conectores en Ajustes y pantalla de llamadas. Salida: el cazador de pisos funciona con un token que solo abre inmuebles y se ve cada llamada.
- [ ] **Fase 2 · Agente autónomo con datos (10 pasos):** `agent_runs.runner`, `agent_run_tokens`, `agent_runner_keys`, clave del runner, ruta `/api/agents/package`, herramientas `log`, `propose_action` y `deliver_result`, workflow `agent-data.yml`, ejecutores de acciones en `src/lib/platform/actions`, permisos por dominio en la ficha y pantalla de ejecución. Salida: una tarea real sobre los gastos vuelve con su informe sin intervención.
- [ ] **Fase 3 · Interruptor GitHub o PC (7 pasos):** runner por defecto en el perfil y por agente y tarea, regla de decisión pura, trabajador del PC en `agents/` (patrón de `studio/local.ps1`), cola, selector en la web y respaldo a GitHub a los 5 minutos. Salida: la misma tarea termina igual en los dos.
- [ ] **Fase 4 · Equipos y coordinador (7 pasos):** `agents.parent_id` y `description`, `src/lib/agents/team.ts`, paquete con subagentes, bloqueo de equipos mixtos sin permiso, registro por agente y pantalla de equipo. Salida: un coordinador con tres especialistas entrega un resultado único.
- [ ] **Fase 5 · Resultados, memoria y horarios (8 pasos):** biblioteca de resultados, aviso de tarea hecha, memoria por agente (`brain_memories.agent_id`), `agent_schedules` con `/api/agents/tick` y workflow con horario, cazador de pisos como agente programado (una semana en paralelo con Cowork) y módulo Trabajo. Salida: pisos y empleo corren como tareas programadas. Riesgo: Claude Code lee páginas sin navegador y los portales pueden bloquearlo; si pasa, ese agente sigue en Cowork.
- [ ] **Fase 6 · Calidad y control (7 pasos):** topes por tarea y por día, acciones de confianza, casos de prueba por agente, panel de salud, avisos de fallo, limpieza (`property_runs`, `/api/inmuebles/mcp`) y, opcional, mover el runner a un repo privado.

Pasos manuales de Raúl: secreto de la sesión corta en Vercel (fase 1); `CLAUDE_CODE_OAUTH_TOKEN` y `AGENT_RUNNER_KEY` en los secretos de GitHub y `GITHUB_AGENT_TOKEN` en Vercel (fase 2); Claude Code con sesión iniciada en el PC (fase 3); CV y criterios de empleo en la web y desactivar las tareas de Cowork (fase 5).

## Armario (pedido el 17 nov 2026)

Módulo nuevo en `/armario` (color `--wardrobe`). Decidido con Raúl: maniquí con prendas recortadas como base y prueba realista con IA como extra opcional; el generador de outfits tiene en cuenta el tiempo, la ocasión y la combinación de colores.

- [x] Migración `wardrobe`: `wardrobe_garments`, `wardrobe_outfits`, `wardrobe_outfit_items`, `wardrobe_settings` (RLS) y bucket privado `wardrobe` de Storage (carpeta = id del usuario). Aplicada en producción.
- [x] **Prendas** (`/armario/prendas`): subir varias fotos a la vez; cada una se reduce, se le quita el fondo en el navegador (`@huggingface/transformers`, modelo RMBG-1.4, la foto no sale del dispositivo), se recorta a la prenda y la IA propone nombre, categoría, colores, abrigo y ocasiones, que se revisan antes de guardar. Si el recorte falla se guarda la foto tal cual. Lista con filtro por categoría, editar y borrar.
- [x] **Probador** (`/armario`): maniquí con un carrusel con profundidad por zona (parte de arriba, pantalón, calzado), abrigo y accesorios; deslizar, tocar los lados o flechas; «Mezclar»; guardar el conjunto como outfit.
- [x] **Estilista**: la IA propone 3 outfits según ocasión, tiempo de hoy (Open-Meteo, gratis y sin clave; la ciudad se guarda en `wardrobe_settings`), una prenda fijada y una petición libre. La app valida cada conjunto (`resolveOutfits`).
- [x] **Outfits** (`/armario/outfits`): guardados, abrir en el probador, borrar.
- [x] Menú: «Armario» añadido; en móvil la barra inferior (8 secciones) solo muestra el nombre de la sección activa.
- [ ] Verificar con fotos reales: el recorte del fondo (descarga ~45 MB la primera vez), la propuesta de etiquetas, el tiempo y el estilista no se han podido probar desde el entorno de desarrollo (sin acceso a esos servicios).
- [x] **«Probar en mí»** (`/armario/probar`): foto de cuerpo entero guardada en privado (`<usuario>/me/person.jpg`); se elige una prenda de arriba (parte de arriba o abrigo) y/o un pantalón y el Space de Hugging Face «Leffa» (ZeroGPU, gratis con el token `HF_TOKEN` de tipo Read, cupo diario) genera la imagen; con arriba y abajo se hacen dos pasadas. La prenda se pasa a fondo blanco con `sharp`. Se guardan las 12 últimas pruebas (`<usuario>/tryon/`). Botón «Probar en mí» también en el probador. Probado de verdad contra el servicio con fotos de ejemplo (15 s arriba + 11 s abajo).
- [x] **Recorte mejorado** (18 nov, tras la primera prueba real: una camiseta en la cama salió con la almohada y un objeto pegados): se descartan los trozos sueltos pequeños de la máscara (`keepMainPieces`) y hay un pincel «Retocar» para borrar o recuperar zonas a mano, al subir la foto y en «Editar prenda» para las ya guardadas.
- [x] Raúl: añadir `HF_TOKEN` en Vercel (Production y Preview) y probar con su foto y sus prendas.
- [ ] Ideas: ajustar a mano tamaño/posición de una prenda en el maniquí; registrar qué se pone cada día.

## Decisiones

- Login solo con Google vía Supabase Auth (sin Clerk).
- Gimnasio por CSV exportado de Hevy (sin Hevy Pro).
- Inversiones: fondos MyInvestor, acciones/ETFs (MyInvestor y MEXEM) y plan de pensiones en Caser (valor a mano). Historial desde 2024.
- APK carga la web publicada (requiere conexión).
- Icono de la app (favicon, icono de Apple y manifiesto) a partir de la imagen de Raúl: recortada a cuadrado sobre negro; `public/icon-512.png` servirá también para la APK.
- Contenido: YouTube, Instagram y TikTok.
- Extractos bancarios: carpeta "Extractos" de Google Drive (PDF).
- Cuenta con acceso (lista blanca): rmolina2003.rm@gmail.com. La lista vive en `private.allowed_emails` (no expuesta por la API); un trigger sobre `auth.users` rechaza cualquier otro email.
- Calendario: se lee el calendario principal directamente de Google (sin tablas). El refresh token de Google se guarda cifrado por la app; la BD nunca ve el valor en claro.

## Kit de componentes con Base UI (10 dic 2026)

- [x] Raúl eligió shadcn sobre Base UI (frente a React Aria, HeroUI y Mantine) y no quiso Sonner para los avisos. El registro de shadcn no es accesible desde el entorno de trabajo, así que los componentes se escribieron siguiendo su patrón (código en `src/components/kit`, estilos con los tokens de `DESIGN.md`).
- [x] Dependencias: `@base-ui/react`, `@tanstack/react-table`, `react-day-picker`, `tailwind-merge`.
- [x] Los 64 `<select>` nativos pasan a `Select` (buscador dentro en listas largas); las 19 confirmaciones `confirm()` pasan a `ask()`; los 8 campos de fecha y mes, a `DateInput`/`MonthInput`; `Sheet` se rehace con Base UI (hoja inferior deslizable en móvil) y la edición de prendas del armario pasa a `Sheet`.
- [x] Avisos flotantes (`notify`, Toast de Base UI) montados en el layout raíz; `FormMessage` los usa para lo que sale bien.
- [x] `DataTable` (TanStack) en Rentabilidad → «Tus fondos» y en las tablas de resultados de las tareas.
- [x] Buscador global ⌘K / Ctrl+K (y «Buscar» en «Más» en el móvil).
- [x] Segunda tanda (11 dic 2026): `Menu` (menú de filas de posiciones, importar/exportar y «Más» del móvil), `Disclosure` (13 `<details>`), `Checkbox` (16 casillas), `Segmented` (7 pestañas hechas a mano y las herramientas del retoque), `Slider` (pincel del retoque) y aviso tras cada borrado confirmado (`settle`).
- [x] Posiciones (11 dic 2026): el reparto por tipo va antes de la lista; cabecera con valor de mercado y B/P diario y abierto (en «Cerradas»: B/P total y cerradas); interruptor Diario/Abiertas que cambia el B/P de cada fila; filas en dos líneas (nombre y precio; «part. @ coste medio» y B/P). En móvil el menú «⋯» se oculta (las acciones están en el panel).
- [x] Ordenar posiciones (11 dic 2026): por B/P (€ o %) del modo elegido (diario o abierto), valor o nombre; en «Cerradas», por fecha de cierre, resultado o nombre. Botón ↓/↑ para el sentido; las que no tienen dato de ayer van siempre al final. Orden e interruptor se recuerdan en el navegador.
- [x] Base de fondos (11 dic 2026): fuera la columna «Máx. caída» de las tablas (sigue en la ficha de cada fondo); «Rent./vol.» (R/V en móvil) visible siempre y ordenable. Cifras sin partir de línea y tabla sin desplazamiento a 360 px.
- [x] Menú configurable (11 dic 2026): Ajustes → Menú. Cada sección va en la barra (máx. 4 en móvil), en «Más» u oculta, y se ordena con ↑/↓. Se guarda en `profiles.nav` (migración `20261211120000_profile_nav`); `resolveNav()` lo aplica a la barra del móvil y a la de escritorio.
- [x] Leído / sin leer en todas las tareas (11 dic 2026): `components/tasks/read-state.tsx` (etiqueta «Sin leer», realce de tarjeta, punto, recuento, píldora-filtro `?sinver=1` y `ReadBar` con «Marcar todo como leído») y `read-toggle.tsx`. Inmuebles, fondo value, portátiles y tareas genéricas usan las mismas piezas; en cada ficha, «Marcar como leído / no leído» (resultados: estado `new`/`seen`; anuncios: `seen_at`, acción `setListingSeen`).
- [x] Tablas unificadas y espacio en el móvil (11 dic 2026): todas las tablas usan `kit/table.tsx` (`TableScroll`, `THead`, `Th`, `Tr`, `Td`, `TFoot`, `GroupRow`) directamente o a través de `DataTable`, que ahora admite grupos, totales y orden en la URL. Migradas: base de fondos (con grupos por subtipo), creador de carteras (3), ficha de fondo, inmuebles (lista y 3 de la ficha), movimientos (orden con `useSort`), ingresos, importadores (3), rentabilidad (2), meses, fondo value, medidas de nutrición y «Ver datos» de los gráficos. En el móvil: relleno de bloques y paneles con `--pad` (16 px), márgenes de página de 12 px, títulos más pequeños y tablas que llegan al borde del bloque.
- [x] Posiciones como tabla (12 dic 2026): se ordenan tocando cualquier columna (posición, valor, B/P en € y %, cierre, resultado) en lugar del desplegable «Ordenar por»; en el móvil quedan nombre (con el valor debajo), B/P y %. El orden se sigue recordando en el navegador. «Nueva compra» pasa a `Fab`: en el móvil salía al final del bloque en vez de encima de la barra.
- [x] Inmuebles: decisión con iconos y acciones rápidas (12 dic 2026). En la ficha, «Tu decisión» son cuatro botones con icono (Investigar, Negociar, Esperar rebaja, Descartar) que guardan al tocarlos, con «Deshacer» en el aviso; tocar la marcada la quita. Al descartar, motivos rápidos con un toque u otro escrito (`setDiscardReason`; las notas ya no llevan el motivo). Favoritos nuevos (`property_listings.favorite`, migración `20261212120000_listing_favorite`): estrella en la ficha, en cada tarjeta y en cada fila de la tabla, filtro «Solo favoritos» y píldora «N favoritos». Las tarjetas y la tabla llevan las mismas acciones rápidas (`QuickActions`) sin abrir la ficha.
- [x] Precios de inversiones (23 dic 2026): cada actualización vuelve a pedir los últimos 7 días (antes solo los días nuevos, así que el precio de hoy se quedaba en el de la primera visita del día y nunca se corregía con el cierre). Si los cierres guardados y los nuevos no casan en escala (split o contrasplit, como el 10:1 de OHLA), se borra y se descarga de nuevo todo el histórico (`historyRescaled`). La página se actualiza sola cada 30 min de 9 a 23 h (antes, solo si faltaba el precio de hoy).
- [x] Error al entrar (26 dic 2026): `ChartScrub` recibía funciones desde gráficos que se pintan en el servidor y Next.js lo rechaza («Functions cannot be passed directly to Client Components»), lo que tumbaba Inicio e Inversiones. Ahora recibe `texts` y `tips` ya calculados.
- [x] Gráficos táctiles (25 dic 2026): `ChartScrub`/`useChartScrub` (`kit/chart-scrub.tsx`) en todos los gráficos (valor de la cartera, ganancia diaria, patrimonio, ingresos y gastos, comparativa con el MSCI World, precio de tareas, tendencias de nutrición y precio de cada posición). Al tocar se ve el valor de ese día y se queda al soltar; antes solo funcionaba con el ratón. Arrastrar por el gráfico de una posición ya no mueve la hoja.
- [x] Precio de la última sesión (25 dic 2026): Yahoo da la sesión en curso (y a veces la última, como la media sesión del 24 de diciembre) con el cierre vacío y el precio solo en `meta.regularMarketPrice`; `parseChart` lo usa para ese día. Antes salía siempre el precio del día anterior.
- [x] Fondos a Morningstar (23 dic 2026): los fondos que cotizaban en Yahoo como «0P….F» pasan solos a Morningstar (`ms:0P…`, el mismo código), que publica el liquidativo antes y sin huecos (Yahoo iba con 1-2 días de retraso y le faltaban días). Solo se cambia si los valores de los últimos 30 días coinciden a menos de un 1 % con los guardados.
- [x] Apariencia (27 dic 2026): Ajustes → Apariencia con 12 paletas, 5 estilos que las transforman (Original, Neutral, Pastel, Llamativo, Contraste) y acabado Cristal o Mate. Se ve al momento, se guarda solo en `profiles.appearance` (migración `20261227120000_profile_appearance`) y vale para todos los dispositivos. Sin elegir nada, la app sigue como estaba. Del plan «Vapor» quedan sin aplicar la letra Archivo, los redondeos, el marcador y la trama de Hoy.
- [x] Identidad «Vapor» (27 dic 2026): letra Archivo (ancha en la cifra principal, estrecha en tablas), radios de 20/12 px, cifra principal sin caja (`scoreboard.tsx`) en Finanzas, Gastos, Inversiones, Posiciones, Nutrición, Cheats, Inmuebles y tareas, secciones separadas por una línea y Hoy rehecho con «la trama», «Te espera» y «Así vas». Todo sale de los tokens de la paleta elegida; el acabado decide si hay cajas (Cristal) o no (Mate). Por defecto, Hollín + Mate.
- [x] Repaso de «Vapor» (27 dic 2026): todas las pantallas vistas con datos inventados a 320, 390 y 1280 px, en Mate y Cristal. Corregidos el punto azul fijo de las pestañas, títulos partidos, zonas de toque pequeñas, cifras separadas de su unidad, filtros de Inmuebles y Movimientos en el móvil, huecos de fotos que faltan y el orden de Posiciones.
- [x] Posiciones (28 dic 2026): Precios, Correo y Archivo en una sola línea; el resultado de actualizar precios, correo y extractos sale en avisos.
- [x] Fondos que no salían por ISIN (28 dic 2026): el buscador por ISIN de Morningstar dejó de funcionar (devuelve la portada de su web), aunque la descarga de valores por código sigue bien. La base de fondos usa primero la cotización de tus posiciones con el mismo ISIN y, si no hay, la ficha permite pegar el enlace de Morningstar (`morningstarIdFrom`, `linkMorningstar`). El mismo día se cambió al buscador actual (`www.morningstar.com/api/v2/search`, por nombre o ISIN) y los datos del fondo salen de `security_details`: gastos y categoría vuelven a rellenarse, también en los que ya estaban.
- [x] Matriz de correlación (28 dic 2026): en Carteras, sección «Correlación entre tus fondos» (`components/funds/correlation.tsx`, `lib/funds/correlation.ts`) a 12 meses, 3 o 5 años con rentabilidades mensuales (el fondo que no cubre el plazo queda vacío; los históricos se piden a `/api/investments/fund-histories` con reintentos, `use-histories.ts`), y «Descargar PDF» con el informe de la cartera (`lib/funds/report-pdf.ts`, `pdf-lib` en el navegador). «Abrir → Mis fondos de verdad» carga los fondos de las posiciones con su peso. Comprobado contra un informe de Morningstar: diferencias de 0,01 como mucho. El PDF lleva una segunda página con tipo de activo, países, sectores y principales posiciones (`lib/funds/composition.ts`, ruta `/api/investments/fund-composition`, guardado 3 días).
- Se quedan nativos a propósito: selectores de archivo, campos de importe (texto para aceptar comas) y el `<dialog>` del retoque.
- [ ] Verificar con datos reales: rellenar un movimiento con «Leer un ticket» (los desplegables y la fecha se actualizan desde código con `setFieldValue`).

## Notas de operación

- Gemini (10 nov 2026): `gemini-2.5-flash` ya no está disponible para cuentas nuevas (404). Modelo por defecto: `gemini-3.8-flash` (variable `GEMINI_MODEL` para cambiarlo). Cada vuelta tarda ~45 s, así que las páginas de agentes tienen `maxDuration = 300`. Si un modelo da 404/503/429 o no responde en 40 s, `llm.ts` prueba hasta 3 modelos Flash que liste Google.

## Cerebro (memoria para otras IAs)

- [x] Migración `brain` (aplicada): `brain_memories`, `brain_links`, `brain_tokens` con RLS, y la función `brain_call` (SECURITY DEFINER) que comprueba el hash del token y es el único acceso sin sesión. `brain_keep_tags` y `brain_realtime` también aplicadas.
- [x] Endpoint MCP `POST /api/brain/mcp` (JSON-RPC sin estado, Bearer token): remember, search, list, get, link, forget, forget_all. Ruta pública en `paths.ts`; sin claves nuevas en Vercel.
- [x] Pantalla `/ia/cerebro`: red de recuerdos (nodos arrastrables, conexiones directas y por etiquetas, búsqueda), detalle, editar, conectar, olvidar, borrar todo, tokens (se ven una vez) y cómo conectar. Se actualiza en directo.
- [x] Tests: red, colocación, servidor MCP, formulario y tokens (237 en total).
- Tipos de `database.types.ts` ampliados a mano con las tres tablas y `brain_call` (regenerar con el MCP de Supabase cuando convenga).
- [ ] Verificación: crear un token, conectar Claude Code (`claude mcp add --transport http cerebro <url> --header "Authorization: Bearer <token>"`), guardar un recuerdo desde la IA y verlo aparecer en la red.
