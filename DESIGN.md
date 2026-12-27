# DESIGN.md — Personal Dashboard

Dirección elegida (noviembre de 2026): **Cristal tipo visionOS** sobre la paleta **Contraste claro**. Fondo oscuro con luces de color difuminadas, paneles de cristal esmerilado flotando encima y un acabado como el de las webs de las grandes tecnológicas. Los colores siguen pensados para leerse con daltonismo.

## Principios

0. **Cristal con mesura.** El cristal (translúcido + desenfoque + reflejo fino arriba) va en bloques, navegación, menús y diálogos; dentro de un bloque, los elementos solo son translúcidos. Esquinas muy redondeadas, nada de cajas pesadas.
1. **El color nunca informa solo.** Todo lo que se distingue por color lleva también texto, signo o forma. Subidas y bajadas llevan siempre signo (+/−) y flecha ▲▼ (`trendClass` de `src/lib/trend.ts`). Los colores de las prendas se dicen con palabras.
2. **Paleta Okabe-Ito.** Ocho colores pensados para distinguirse con cualquier tipo de daltonismo. No se inventan colores nuevos fuera de ella.
3. **Un color por módulo.** El color dice "de qué va esto", no decora. Como mucho 3 bloques de color por pantalla.
4. **Contraste alto.** Texto principal blanco; secundario ≥ 7:1 sobre los bloques. Nada de gris sobre gris.
5. **Las cifras mandan.** Números grandes, en negrita y siempre tabulares.
6. **Movimiento con intención.** Transiciones cortas (150–200 ms) y respeto a `prefers-reduced-motion`.

## Tokens (fuente de verdad: `src/app/globals.css`)

| Token                          | Valor                 | Uso                                                           |
| ------------------------------ | --------------------- | ------------------------------------------------------------- |
| `--bg`                         | `#0A0E1A` + luces     | Fondo: tres luces difuminadas (celeste, púrpura, verde) fijas |
| `--surface`                    | blanco al 8 %         | Bloques de cristal (con desenfoque)                           |
| `--surface-2`                  | blanco al 10 %        | Elementos dentro de un bloque (sin desenfoque propio)         |
| `--surface-solid`              | `rgb(22 27 40 / .86)` | Menús desplegables y diálogos (cristal denso)                 |
| `--border`                     | blanco al 14 %        | Borde de cristal                                              |
| `--border-strong`              | blanco al 24 %        | Inputs, separadores, hover                                    |
| `--text`                       | `#FFFFFF`             | Texto principal                                               |
| `--text-muted`                 | `#C9D1DB`             | Texto secundario                                              |
| `--selected` / `--on-selected` | blanco / `#0A0E1A`    | Botón principal y pestaña activa: cápsula blanca              |
| `--finance`                    | `#56B4E9`             | Finanzas, acento y subidas (celeste)                          |
| `--nutrition`                  | `#009E73`             | Nutrición (verde azulado)                                     |
| `--wardrobe`                   | `#CC79A7`             | Armario (púrpura rojizo)                                      |
| `--content`                    | `#E8EEF3`             | Cerebro, Tareas y agenda (hueso)                              |
| `--attention`                  | `#F0E442`             | Algo espera tu acción (amarillo, siempre con «!»)             |
| `--expense`                    | `#E69F00`             | Gastos y bajadas (naranja)                                    |
| `--extra`                      | `#D55E00`             | Series y categorías extra (bermellón)                         |

Radios: bloques `26px`, elementos internos `16px`, botones y pestañas en cápsula (`999px`). Clases: `.glass` para cristal suelto; `bg-surface` ya es cristal.

### Apariencia configurable (Ajustes → Apariencia)

La tabla de arriba es la apariencia de siempre (paleta «Medianoche», estilo «Original», acabado «Cristal»). El usuario puede cambiarla; se guarda en `profiles.appearance` y el servidor la pinta como variables CSS (`appearanceCss` en `src/lib/appearance/theme.ts`).

- **Paleta** (`palettes.ts`): 12 bases oscuras. Solo cambian fondo, superficies, texto y color propio. Para añadir una basta con otra entrada en la lista.
- **Estilo** (`STYLES`): transforma cualquier paleta en OKLCH sin cambiarle el tono. Original, Neutral, Pastel, Llamativo y Contraste. También aclara o apaga los colores de módulo, nunca los cambia por otros.
- **Acabado:** Cristal (luces y desenfoque) o Mate (colores lisos).
- **Por eso, en los componentes solo tokens:** nada de colores en hexadecimal ni `backdrop-blur-*` a mano (usar `[backdrop-filter:var(--glass-blur)]`), o ese trozo no cambiará con la paleta.
- `theme.test.ts` comprueba las 120 combinaciones: contraste del texto y que subidas y bajadas se distingan con daltonismo.

## Tipografía

- **Inter** (variable) en todo, la más cercana a la letra de Apple. Autoalojada con `@fontsource-variable/inter`.
- Cifras: 700–800, tabulares (`tnum`) y con tracking ligeramente negativo. Títulos: 700. Texto: 400–500.

## Componentes base

- **Bloque:** `Tile` o `tileClass` de `ui.tsx` (`rounded-tile border border-border bg-surface p-(--pad)`, cristal). `--pad` vale 1 rem en el móvil y 1,5 rem desde 40 rem: no poner `p-6` a mano. Márgenes de página en `PageShell` (12 px en el móvil).
- **Botón principal / pestaña activa:** cápsula `bg-selected text-on-selected`. Secundario: cápsula de cristal.
- **Navegación:** barra superior de cristal flotante (escritorio) con las secciones en el centro y Ajustes como icono a la derecha; cápsula flotante abajo (móvil) con hasta 4 secciones y «Más». Qué secciones salen y su orden lo elige el usuario en Ajustes → Menú (`profiles.nav`, `resolveNav()` en `src/lib/navigation.ts`); nunca se fija la lista en un componente.
- **Leído / sin leer:** toda lista de resultados (tareas, radar de inmuebles…) usa `components/tasks/read-state.tsx`: etiqueta «Sin leer», tarjeta con borde `content`, título en negrita, píldora «N sin leer» que filtra (`?sinver=1`) y «Marcar todo como leído». Abrir un resultado lo marca como leído; en su ficha, «Marcar como no leído». Nunca otra palabra («nuevo», «sin ver») ni otro estilo.
- **Estructura de cada sección:** cabecera con el título grande, las subsecciones como control segmentado (`SectionHead` + `SectionTabs`) y la acción principal a la derecha; debajo, mosaico (bento) con bloques de distinto tamaño: la cifra importante en un bloque grande y los datos de apoyo en bloques pequeños con el contenido centrado.
- **Píldora:** `rounded-full bg-surface-2 px-3 py-1 text-sm`.
- **Subida / bajada:** `className={trendClass(valor)}` y el número con signo.
- **Kit de componentes (`src/components/kit`, patrón shadcn sobre Base UI):** el código vive en el repo y se escribe con los tokens de aquí; nunca el aspecto por defecto.
  - `Select`: desplegable propio. Acepta `<option>`/`<optgroup>` como un `<select>` y envía su valor en formularios; con más de 12 opciones lleva buscador dentro (palabras en cualquier orden, sin tildes). No usar `<select>` nativo.
  - `DateInput` / `MonthInput`: calendario en español, lunes primero, con «Hoy» y «Borrar». No usar `type="date"`.
  - `Sheet` (`src/components/sheet.tsx`): diálogo centrado o panel lateral; en el móvil, hoja inferior que se cierra deslizando.
  - `ask()`: confirmación propia (en lugar de `confirm()`); el botón de una acción que destruye algo va en naranja con icono de aviso.
  - `notify()`: aviso flotante abajo (encima de la barra en móvil), se cierra solo o deslizando; admite «Deshacer». `FormMessage` ya lo usa para lo que sale bien; los errores se quedan junto al formulario con «!».
  - **Tablas: siempre con `kit/table.tsx`.** No escribir `<table>`, `<th>` ni `<td>` a mano. Cambiar el aspecto de una tabla se hace ahí y cambia todas.
    - `DataTable` (TanStack Table): la tabla normal. Ordena tocando cualquier título (▲▼ y `aria-sort`, otra vez invierte), datos que faltan siempre al final, grupos (`groups`), totales (`footer`), filas fijas (`pinned`), buscador opcional, columnas con título corto en el móvil (`short`) y ocultas en pantallas estrechas (`hideBelow`). Con el orden en la URL: `sort` + `sortHref`.
    - Tablas especiales (selección múltiple, pesos editables, matrices): `TableScroll` + `THead`/`Th` + `Tr`/`Td` (`rowHeader` en la primera columna) + `TFoot`. Para ordenarlas a mano, `useSort` (`kit/use-sort.ts`).
    - `TableScroll` sale hasta el borde del bloque en el móvil y se desliza de lado dentro de él; la página nunca se desplaza en horizontal.
  - Buscador global: ⌘K / Ctrl+K o «Buscar» en «Más» (móvil). Las páginas están en `src/lib/command-pages.ts`.
  - `Fab` (`kit/fab.tsx`): acción principal de una pantalla. En escritorio va en su sitio; en el móvil flota encima de la barra. Se pinta en `<body>`, porque dentro de un bloque de cristal (`backdrop-filter`) un `fixed` se coloca respecto al bloque. No poner `fixed` a mano dentro de bloques.
  - `Menu`: menú de acciones o enlaces (teclado y lector de pantalla incluidos). No hacer menús a mano con `useState` y clics fuera.
  - `Disclosure`: apartado plegable con flecha que gira y altura animada. No usar `<details>`.
  - `Checkbox`: casilla propia; en formularios envía `on` como la nativa. No usar `type="checkbox"`.
  - `Segmented`: elegir una opción entre pocas (periodos, vistas, modos); variante `track` (barra) o `pills`. No usar `role="tablist"` hecho a mano.
  - `Slider`: deslizador. No usar `type="range"`.
  - `settle(acción, "Borrado")`: tras una confirmación con `ask()`, ejecuta la acción y avisa con un toast; si falla, aviso de error sin romper la página.
- **Gráficas:** línea de 3 px con extremo redondeado y punto en el último valor; barras ≤ 24 px; rejilla de 1 px recesiva; leyenda si hay ≥ 2 series; textos en tokens de texto (nunca del color de la serie); tooltip y tabla de datos accesible. **El punto marcado siempre con `kit/chart-scrub.tsx`** (`ChartScrub` encima del gráfico, con `texts` y `tips` ya calculados —nunca funciones, porque los gráficos se pintan en el servidor—, o `useChartScrub` si el valor va en otro sitio): dedo (tocar o arrastrar; se queda al soltar y se quita tocando fuera), ratón (al pasar) y flechas del teclado. Lleva `data-base-ui-swipe-ignore`, así que arrastrar por un gráfico dentro de una hoja no la mueve. No hacer más tooltips solo con `hover`. Ingresos = `--finance`, gastos = `--expense`. Validar las parejas nuevas con la skill `dataviz`.

## Prohibido (señales de "hecho con IA")

- Rojo frente a verde para distinguir algo, o cualquier dato que solo se entienda por el color.
- Glows de neón y degradados saturados de fondo (las luces van difuminadas y detrás del cristal).
- Tres tarjetas iguales en fila como recurso por defecto.
- Emojis como iconos.
- Tema por defecto de shadcn/ui sin re-estilizar.
- Texto en degradado en titulares.
- Cifras o nombres inventados en producción: si falta un dato, se muestra vacío o "—".

## Skills de apoyo

Ver `.claude/skills/SOURCES.md`. `dataviz` para colores de gráficas (con validador de daltonismo) y `web-design-guidelines` antes de cerrar una fase con UI nueva.
