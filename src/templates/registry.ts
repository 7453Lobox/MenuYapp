/**
 * The ten templates. All share the same structure and modules; each one brings its look (colours, letters, layout),
 * its opening texts and a sample menu to start from. Sample restaurants are invented.
 */
import type { OptionGroup } from "@/lib/menu";
import type { Currency } from "@/lib/country";

export type HeroLayout = "plate" | "cover" | "split" | "type" | "stack";
export type ListLayout = "rows" | "grid" | "columns" | "vitrine" | "dots" | "medal" | "index" | "poster" | "reel" | "mosaic" | "bold" | "zigzag" | "duo";
export type TemplateId = "brasa" | "minimal" | "bistro" | "street" | "cafe" | "nocturno" | "mercado" | "pizzeria" | "saludable" | "gourmet";
export type Vars = { bg: string; fg: string; card: string; card2: string; border: string; muted: string; primary: string; accent: string; ink: string; inkFg: string };
export type SampleDish = { id: string; name: string; price: number; desc?: string; tag?: string; img?: string; options?: OptionGroup[] };
export type SampleCategory = { id: string; name: string; note?: string; img?: string; items: SampleDish[] };
export type Template = {
  id: TemplateId; name: string; tagline: string; niches: string[]; scheme: "light" | "dark"; vars: Vars;
  head: string; body: string; radius: number; upper: boolean; hero: HeroLayout; list: ListLayout; rail: "photo" | "flat";
  brand: { name: string; slogan: string; tagline: string; specialty: string; city: string; address: string };
  photos: { hero: string; hero2: string; step1: string; step2: string; step3: string; expand: string; facade: string };
  texts: Record<string, string>; menu: SampleCategory[]; featured: string[]; combos: string;
};

const p = (t: string, k: string) => `/t/${t}-${k}.webp`;
const size = (...c: [string, number][]): OptionGroup => ({ id: "tamano", name: "Tamaño", kind: "size", min: 1, max: 1, choices: c.map(([name, price], i) => ({ id: `t${i + 1}`, name, price })) });
const pick = (id: string, name: string, min: number, max: number, ...c: (string | [string, number])[]): OptionGroup => ({ id, name, kind: "choice", min, max, choices: c.map((x, i) => (typeof x === "string" ? { id: `${id}${i + 1}`, name: x, price: 0 } : { id: `${id}${i + 1}`, name: x[0], price: x[1] })) });
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
type Raw = [name: string, price: number, desc?: string | undefined, extra?: Partial<SampleDish>];
const cat = (name: string, items: Raw[], extra: Partial<SampleCategory> = {}): SampleCategory => ({ id: slug(name), name, items: items.map(([n, price, desc, x]) => ({ id: slug(n), name: n, price, ...(desc ? { desc } : {}), ...x })), ...extra });

const TERM = pick("termino", "Término de la carne", 1, 1, "Tres cuartos", "Medio", "Bien asada");
const DRINK = pick("bebida", "Bebida", 1, 1, "Gaseosa", "Limonada", "Agua");

const BASE: Template[] = [
  {
    id: "brasa", name: "Brasa", tagline: "Madera, fuego y fotos grandes", niches: ["Hamburguesas", "Asados", "Parrilla"], scheme: "dark",
    vars: { bg: "#17100C", fg: "#FBF3EA", card: "#241912", card2: "#2F2119", border: "#46332A", muted: "#C3B0A1", primary: "#F26A1B", accent: "#F7B267", ink: "#0D0806", inkFg: "#FBF3EA" },
    head: "Roboto Slab", body: "Onest", radius: 18, upper: false, hero: "stack", list: "grid", rail: "photo",
    brand: { name: "Leña & Humo", slogan: "El fuego hace la diferencia", tagline: "Hamburguesas y asados", specialty: "Hamburguesas y asados a la leña", city: "Medellín", address: "Calle 10 # 40-18" },
    photos: { hero: p("brasa", "a"), hero2: p("brasa", "b"), step1: p("brasa", "bg"), step2: p("brasa", "a"), step3: p("brasa", "c"), expand: p("brasa", "b"), facade: p("brasa", "bg") },
    texts: { heroLead: "Carne madurada, **leña de verdad** y pan recién horneado. Elige, arma y pide en un minuto.", marquee: "A la leña, Pan de la casa, Carne madurada, Humo lento, Salsas propias", step1Title: "Leña encendida", step1Text: "Prendemos temprano para que la brasa esté en su punto.", step2Title: "Carne al punto", step2Text: "Tú eliges el término y nosotros lo respetamos.", step3Title: "Directo a tu mesa", step3Text: "Caliente, con papas crocantes y bebida bien fría.", expandTitle: "Doce horas\nde *humo lento*", expandText: "Nuestra parrillada se cocina sin prisa: costilla, chorizo artesanal y papa criolla para compartir.", featTitle: "Los que más salen", comboTitle: "Combos con hambre" },
    menu: [
      cat("Hamburguesas", [
        ["La Leñadora", 34000, "Doble carne madurada, costilla desmechada, queso fundido y plátano maduro.", { img: p("brasa", "a"), tag: "La favorita", options: [size(["Sencilla", 34000], ["Doble", 43000]), TERM, pick("extra", "Extras", 0, 4, ["Tocineta", 5000], ["Queso cheddar", 4000], ["Huevo", 3000], ["Aguacate", 4500])] }],
        ["Clásica de brasa", 25000, "180 g de res, lechuga, tomate, cebolla caramelizada y salsa de la casa.", { options: [TERM, pick("extra", "Extras", 0, 3, ["Tocineta", 5000], ["Queso cheddar", 4000], ["Huevo", 3000])] }],
        ["Pollo crocante", 24000, "Pechuga apanada, ensalada de col y miel picante."],
      ]),
      cat("Asados", [
        ["Parrillada para dos", 78000, "Costilla ahumada, chorizo, morcilla, cerdo, papa criolla y arepa.", { img: p("brasa", "b"), tag: "Para compartir" }],
        ["Costillas BBQ", 42000, "Costillas de cerdo en cocción lenta con papas.", { options: [pick("acomp", "Acompañante", 1, 1, "Papas a la francesa", "Papa criolla", "Ensalada")] }],
        ["Punta de anca", 46000, "250 g a la brasa con chimichurri.", { options: [TERM] }],
      ]),
      cat("Combos", [["Combo Leñador", 46000, "La Leñadora sencilla, papas y bebida.", { options: [TERM, DRINK] }], ["Combo amigos", 92000, "Tres hamburguesas clásicas, papas grandes y tres bebidas."]]),
      cat("Bebidas", [["Granizado de frutos rojos", 13000, "Mora, fresa y hierbabuena.", { img: p("brasa", "c") }], ["Limonada de panela", 8000], ["Cerveza artesanal", 14000], ["Gaseosa", 5000]]),
    ],
    featured: ["la-lenadora", "parrillada-para-dos", "granizado-de-frutos-rojos", "costillas-bbq", "clasica-de-brasa"], combos: "combos",
  },
  {
    id: "minimal", name: "Minimal", tagline: "Blanco, tipografía fina", niches: ["Cocina de autor", "Restobar", "Sushi"], scheme: "light",
    vars: { bg: "#FFFFFF", fg: "#161616", card: "#FFFFFF", card2: "#F5F5F4", border: "#E5E5E3", muted: "#6B6B68", primary: "#1C1C1C", accent: "#6F6A60", ink: "#1C1C1C", inkFg: "#FAFAF9" },
    head: "Jost", body: "Jost", radius: 6, upper: false, hero: "type", list: "rows", rail: "photo",
    brand: { name: "Taller Blanco", slogan: "Sabores puros y sin prisa", tagline: "Cocina de temporada", specialty: "Cocina de temporada", city: "Bogotá", address: "Carrera 5 # 69-12" },
    photos: { hero: p("minimal", "a"), hero2: p("minimal", "b"), step1: p("minimal", "bg"), step2: p("minimal", "b"), step3: p("minimal", "a"), expand: p("minimal", "a"), facade: p("minimal", "bg") },
    texts: { heroLead: "Pocos ingredientes, bien elegidos. La carta cambia con la temporada.", marquee: "Temporada, Producto local, Pesca responsable, Sin prisa", step1Title: "El producto", step1Text: "Compramos poco y a diario, a quien lo cultiva o lo pesca.", step2Title: "La técnica", step2Text: "La justa para que se note el ingrediente.", step3Title: "La mesa", step3Text: "Limpia, tranquila y a tu ritmo.", expandTitle: "Menos cosas,\n*mejor hechas*", expandText: "Salmón marcado, puré de guisantes y aceite de hierbas. Un plato que explica quiénes somos.", featTitle: "Nuestra selección", comboTitle: "Menús" },
    menu: [
      cat("Entradas", [["Vieira y brotes", 38000, "Vieira sellada, crema de coliflor y brotes tiernos.", { img: p("minimal", "b") }], ["Tartar de res", 36000, "Yema curada y pan tostado."], ["Remolacha asada", 26000, "Queso de cabra y avellana.", { tag: "Vegetariano" }]]),
      cat("Principales", [["Salmón y guisantes", 58000, "Salmón marcado, puré de guisantes y aceite de hierbas.", { img: p("minimal", "a"), tag: "De la casa" }], ["Arroz de hongos", 46000, "Hongos de temporada y parmesano."], ["Pollo de campo", 48000, "Jugo de asado y zanahoria."]]),
      cat("Menús", [["Menú del taller", 89000, "Entrada, principal y postre.", { options: [pick("entrada", "Entrada", 1, 1, "Vieira y brotes", "Remolacha asada"), pick("principal", "Principal", 1, 1, "Salmón y guisantes", "Arroz de hongos", "Pollo de campo")] }]]),
      cat("Postres", [["Cítricos y merengue", 22000], ["Chocolate 70 %", 24000, "Sal marina y aceite de oliva."]]),
    ],
    featured: ["salmon-y-guisantes", "vieira-y-brotes", "arroz-de-hongos", "tartar-de-res"], combos: "menus",
  },
  {
    id: "bistro", name: "Bistró", tagline: "Elegante, en columnas", niches: ["Bistró", "Cocina francesa", "Vinos"], scheme: "light",
    vars: { bg: "#FBF7EF", fg: "#2A171C", card: "#FFFDF8", card2: "#F3EBDC", border: "#E0D2B8", muted: "#75615F", primary: "#5A1A2B", accent: "#94713A", ink: "#2B0F17", inkFg: "#FBF3E4" },
    head: "Playfair Display", body: "Onest", radius: 10, upper: false, hero: "split", list: "columns", rail: "photo",
    brand: { name: "Maison Clara", slogan: "Cocina de autor y buena mesa", tagline: "Bistró y vinos", specialty: "Cocina de bistró", city: "Cartagena", address: "Calle del Curato # 38-20" },
    photos: { hero: p("bistro", "a"), hero2: p("bistro", "c"), step1: p("bistro", "bg"), step2: p("bistro", "b"), step3: p("bistro", "c"), expand: p("bistro", "a"), facade: p("bistro", "bg") },
    texts: { heroLead: "Recetas de siempre, vinos bien servidos y una mesa para quedarse.", marquee: "Recetas de siempre, Vinos por copa, Pan de masa madre, Mantequilla francesa", step1Title: "La mesa", step1Text: "Velas, mantel y la conversación que haga falta.", step2Title: "La olla", step2Text: "Guisos lentos con vino tinto y hierbas frescas.", step3Title: "La copa", step3Text: "Te recomendamos el vino que va con tu plato.", expandTitle: "Entrecot con\n*mantequilla de hierbas*", expandText: "Madurado 28 días, sellado en hierro y servido con papas al romero.", featTitle: "Recomendados de la casa", comboTitle: "Menús de la casa" },
    menu: [
      cat("Entradas", [["Sopa de cebolla", 26000, "Gratinada con gruyer."], ["Paté de campaña", 32000, "Pepinillos y mostaza antigua."], ["Ensalada nizarda", 34000, "Atún, huevo y aceitunas."]]),
      cat("Platos fuertes", [["Entrecot de la casa", 68000, "Con mantequilla de hierbas y papas al romero.", { img: p("bistro", "a"), tag: "Recomendado", options: [TERM, pick("salsa", "Salsa", 0, 1, "Pimienta verde", "Vino tinto")] }], ["Ragú de res", 52000, "Guiso lento al vino tinto.", { img: p("bistro", "b") }], ["Pato confitado", 64000, "Lentejas y naranja."], ["Trucha a la mantequilla", 49000]]),
      cat("Menús", [["Menú de mediodía", 58000, "Entrada, plato fuerte y café.", { options: [pick("entrada", "Entrada", 1, 1, "Sopa de cebolla", "Ensalada de la casa"), pick("fuerte", "Plato fuerte", 1, 1, "Ragú de res", "Trucha a la mantequilla")] }]]),
      cat("Vinos", [["Copa de tinto", 26000, "Pregunta por la selección del día.", { img: p("bistro", "c") }], ["Copa de blanco", 26000], ["Botella de la casa", 118000]]),
    ],
    featured: ["entrecot-de-la-casa", "ragu-de-res", "copa-de-tinto", "pato-confitado"], combos: "menus",
  },
  {
    id: "street", name: "Street", tagline: "Colores vivos, comida rápida", niches: ["Perros", "Salchipapas", "Food truck"], scheme: "dark",
    vars: { bg: "#15151C", fg: "#FFFFFF", card: "#1F1F29", card2: "#2A2A36", border: "#3B3B4A", muted: "#B9B9C8", primary: "#FF4A3D", accent: "#FFC800", ink: "#0B0B10", inkFg: "#FFFFFF" },
    head: "Anton", body: "Onest", radius: 14, upper: true, hero: "cover", list: "grid", rail: "flat",
    brand: { name: "La Esquina", slogan: "Antojo al instante", tagline: "Perros, papas y buena calle", specialty: "Comida callejera", city: "Cali", address: "Avenida Sexta # 24-31" },
    photos: { hero: p("street", "bg"), hero2: p("street", "a"), step1: p("street", "bg"), step2: p("street", "a"), step3: p("street", "b"), expand: p("street", "b"), facade: p("street", "bg") },
    texts: { heroLead: "Perros cargados, salchipapas y combos. **Sin fila**: pide desde tu celular.", marquee: "Sin fila, Papas crocantes, Salsas de la casa, Hasta tarde", step1Title: "Llega con hambre", step1Text: "Estamos en la esquina de siempre, con las luces prendidas.", step2Title: "Ponle de todo", step2Text: "Tocineta, quesos, ripio y las salsas que quieras.", step3Title: "Cómelo ya", step3Text: "Sale en minutos y quema los dedos.", expandTitle: "Salchipapa\n*sin miedo*", expandText: "Papas dobles, salchicha ranchera, queso fundido y salsa rosada. Trae refuerzos.", featTitle: "Se acaban rápido", comboTitle: "Combos" },
    menu: [
      cat("Perros", [["Perro bestial", 19000, "Salchicha americana, tocineta, cheddar y papas.", { img: p("street", "a"), tag: "Nº 1", options: [size(["Normal", 19000], ["Gigante", 26000]), pick("extra", "Ponle más", 0, 4, ["Tocineta", 3500], ["Queso", 3000], ["Huevo de codorniz", 2000], ["Maíz", 2000])] }], ["Perro sencillo", 13000, "Ripio, salsas y queso."], ["Choriperro", 17000, "Chorizo santarrosano y guacamole."]]),
      cat("Papas", [["Salchipapa cargada", 24000, "Papas, salchicha, queso fundido y salsa rosada.", { img: p("street", "b"), tag: "Para dos", options: [size(["Personal", 24000], ["Para compartir", 36000])] }], ["Papas con todo", 28000, "Carne desmechada, pollo y maíz."], ["Papas solas", 9000]]),
      cat("Combos", [["Combo perro", 27000, "Perro bestial, papas y bebida.", { options: [DRINK] }], ["Combo parche", 72000, "Tres perros, salchipapa grande y tres bebidas."]]),
      cat("Bebidas", [["Gaseosa con hielo", 6000, undefined, { img: p("street", "c") }], ["Malteada", 14000, undefined, { options: [pick("sabor", "Sabor", 1, 1, "Vainilla", "Fresa", "Chocolate")] }], ["Agua", 4000]]),
    ],
    featured: ["perro-bestial", "salchipapa-cargada", "gaseosa-con-hielo", "choriperro", "papas-con-todo"], combos: "combos",
  },
  {
    id: "cafe", name: "Café", tagline: "Cálido, para cafeterías", niches: ["Cafetería", "Repostería", "Brunch"], scheme: "light",
    vars: { bg: "#FBF5EC", fg: "#38231D", card: "#FFFFFF", card2: "#F3E8D9", border: "#E5D3BE", muted: "#7A6257", primary: "#B45A33", accent: "#8A5A3C", ink: "#38231D", inkFg: "#FBF1E4" },
    head: "Nunito", body: "Nunito", radius: 26, upper: false, hero: "plate", list: "rows", rail: "photo",
    brand: { name: "Molino Dulce", slogan: "Tu pausa perfecta del día", tagline: "Café y repostería", specialty: "Café de origen y repostería", city: "Manizales", address: "Carrera 23 # 62-15" },
    photos: { hero: p("cafe", "a"), hero2: p("cafe", "b"), step1: p("cafe", "c"), step2: p("cafe", "b"), step3: p("cafe", "a"), expand: p("cafe", "b"), facade: p("cafe", "bg") },
    texts: { heroLead: "Café de origen, repostería del día y un rincón tranquilo para quedarte.", marquee: "Café de origen, Recién horneado, Desayunos todo el día, Leche vegetal", step1Title: "Molemos al momento", step1Text: "Grano de fincas vecinas, tostado cada semana.", step2Title: "Horneamos temprano", step2Text: "Croissants, tortas y galletas que salen a las siete.", step3Title: "Te guardamos mesa", step3Text: "Con enchufe, wifi y buena luz.", expandTitle: "Algo dulce\npara *seguir el día*", expandText: "Cheesecake con frutos rojos de verdad, hecho en casa todas las mañanas.", featTitle: "Para acompañar el café", comboTitle: "Desayunos" },
    menu: [
      cat("Café", [["Capuchino", 9500, "Doble espresso y leche texturizada.", { img: p("cafe", "a"), options: [size(["Pequeño", 9500], ["Grande", 12000]), pick("leche", "Leche", 1, 1, "Entera", "Deslactosada", ["Almendra", 2500], ["Avena", 2500])] }], ["Filtrado en Chemex", 14000, "Para dos tazas.", { img: p("cafe", "c") }], ["Espresso", 6000], ["Latte de vainilla", 11500]]),
      cat("Repostería", [["Cheesecake de frutos rojos", 15000, "Con coulis hecho en casa.", { img: p("cafe", "b"), tag: "Del día" }], ["Croissant de almendra", 9000], ["Torta de zanahoria", 12000], ["Galleta de avena", 6000]]),
      cat("Desayunos", [["Desayuno Molino", 24000, "Huevos, pan de masa madre, fruta y café.", { options: [pick("huevos", "Huevos", 1, 1, "Revueltos", "Fritos", "Pochados"), pick("cafe", "Café", 1, 1, "Americano", "Capuchino", "Chocolate")] }], ["Tostada de aguacate", 19000, "Huevo pochado y semillas."]]),
    ],
    featured: ["capuchino", "cheesecake-de-frutos-rojos", "filtrado-en-chemex", "croissant-de-almendra"], combos: "desayunos",
  },
  {
    id: "nocturno", name: "Nocturno", tagline: "Bar y coctelería", niches: ["Bar", "Coctelería", "Gastrobar"], scheme: "dark",
    vars: { bg: "#0E0F14", fg: "#F7EFE2", card: "#181A22", card2: "#21242F", border: "#363A48", muted: "#B4AFA6", primary: "#F39A1E", accent: "#F6C26B", ink: "#07080B", inkFg: "#F7EFE2" },
    head: "Bodoni Moda", body: "Onest", radius: 12, upper: false, hero: "cover", list: "vitrine", rail: "photo",
    brand: { name: "Bar Medianoche", slogan: "Cócteles de autor y noche larga", tagline: "Coctelería y tapas", specialty: "Coctelería de autor", city: "Bogotá", address: "Calle 85 # 12-44" },
    photos: { hero: p("nocturno", "bg"), hero2: p("nocturno", "a"), step1: p("nocturno", "bg"), step2: p("nocturno", "a"), step3: p("nocturno", "b"), expand: p("nocturno", "a"), facade: p("nocturno", "bg") },
    texts: { heroLead: "Clásicos bien hechos, creaciones propias y tapas para alargar la noche.", marquee: "Hielo tallado, Barra abierta, Música en vivo, Hasta las dos", step1Title: "La barra", step1Text: "Más de cien botellas y alguien que sabe usarlas.", step2Title: "El trago", step2Text: "Dinos qué te gusta y te lo preparamos.", step3Title: "La tapa", step3Text: "Algo de comer para que la noche rinda.", expandTitle: "Negroni\n*de medianoche*", expandText: "Ginebra, vermut reposado y naranja quemada, con un solo hielo grande.", featTitle: "De nuestra barra", comboTitle: "Para la mesa" },
    menu: [
      cat("Cócteles", [["Negroni de medianoche", 36000, "Ginebra, vermut reposado y naranja quemada.", { img: p("nocturno", "a"), tag: "De la casa" }], ["Margarita de pera", 34000, "Tequila blanco, pera y limón.", { img: p("nocturno", "c") }], ["Old fashioned", 38000], ["Mocktail de maracuyá", 22000, "Sin alcohol.", { tag: "Sin alcohol" }]]),
      cat("Tapas", [["Montaditos de roast beef", 32000, "Cuatro unidades con mostaza y rúgula.", { img: p("nocturno", "b") }], ["Croquetas de jamón", 28000], ["Tabla de quesos", 48000]]),
      cat("Para la mesa", [["Ronda de amigos", 128000, "Cuatro cócteles y una tapa.", { options: [pick("coctel", "Elige los cócteles", 1, 4, "Negroni", "Margarita de pera", "Old fashioned", "Mocktail"), pick("tapa", "Tapa", 1, 1, "Montaditos", "Croquetas")] }]]),
      cat("Cervezas y vinos", [["Cerveza de barril", 16000], ["Copa de vino", 26000]]),
    ],
    featured: ["negroni-de-medianoche", "margarita-de-pera", "montaditos-de-roast-beef", "old-fashioned"], combos: "para-la-mesa",
  },
  {
    id: "mercado", name: "Mercado", tagline: "Tarjetas tipo vitrina", niches: ["Mercado gourmet", "Panadería", "Delicatessen"], scheme: "light",
    vars: { bg: "#FAF7F0", fg: "#1D2D24", card: "#FFFFFF", card2: "#EFEADD", border: "#DAD3C1", muted: "#5F6B62", primary: "#1F4A35", accent: "#B4582A", ink: "#15301F", inkFg: "#F7F3E8" },
    head: "Barlow Condensed", body: "Onest", radius: 16, upper: false, hero: "split", list: "vitrine", rail: "photo",
    brand: { name: "Plaza Norte", slogan: "Sabores frescos de vitrina", tagline: "Mercado y cocina", specialty: "Mercado gourmet", city: "Barranquilla", address: "Calle 84 # 51-20" },
    photos: { hero: p("mercado", "a"), hero2: p("mercado", "b"), step1: p("mercado", "bg"), step2: p("mercado", "b"), step3: p("mercado", "c"), expand: p("mercado", "b"), facade: p("mercado", "bg") },
    texts: { heroLead: "Pan de masa madre, quesos, bowls y todo lo que ves en la vitrina, listo para llevar.", marquee: "Pan de masa madre, Quesos madurados, Producto local, Para llevar", step1Title: "Recibimos temprano", step1Text: "Verdura, pescado y queso de productores que conocemos.", step2Title: "Horneamos dos veces", step2Text: "Pan caliente en la mañana y en la tarde.", step3Title: "Llévalo o quédate", step3Text: "Lo servimos en la barra o te lo empacamos.", expandTitle: "Pan de\n*48 horas*", expandText: "Masa madre, harina de molino y dos días de reposo. Corteza que cruje y miga que perfuma.", featTitle: "Hoy en la vitrina", comboTitle: "Cajas y canastas" },
    menu: [
      cat("Bowls", [["Bowl de temporada", 28000, "Pollo, lentejas, garbanzo tostado y aguacate.", { img: p("mercado", "a"), options: [pick("proteina", "Proteína", 1, 1, "Pollo", "Tofu", ["Salmón", 9000])] }], ["Ceviche del puerto", 34000, "Pesca del día, limón y cilantro.", { img: p("mercado", "c") }]]),
      cat("Panadería", [["Pan de masa madre", 18000, "Hogaza de 700 g.", { img: p("mercado", "b"), tag: "Recién horneado" }], ["Baguette", 8000], ["Focaccia de romero", 14000]]),
      cat("Quesos y charcutería", [["Tabla del mercado", 58000, "Tres quesos, dos embutidos y pan."], ["Queso azul", 22000, "150 g."], ["Jamón serrano", 26000, "100 g."]]),
      cat("Cajas y canastas", [["Canasta de desayuno", 74000, "Pan, queso, fruta, mermelada y café.", { options: [pick("cafe", "Café", 1, 1, "Molido", "En grano")] }]]),
    ],
    featured: ["bowl-de-temporada", "pan-de-masa-madre", "ceviche-del-puerto", "tabla-del-mercado"], combos: "cajas-y-canastas",
  },
  {
    id: "pizzeria", name: "Pizzería", tagline: "Italiano y rústico", niches: ["Pizzería", "Pastas", "Trattoria"], scheme: "light",
    vars: { bg: "#FBF5EA", fg: "#2B1A14", card: "#FFFDF9", card2: "#F3E8D6", border: "#E2D0B6", muted: "#75604F", primary: "#B3261E", accent: "#2F6B45", ink: "#2A1510", inkFg: "#FBF1E1" },
    head: "Oswald", body: "Onest", radius: 14, upper: false, hero: "plate", list: "grid", rail: "photo",
    brand: { name: "Forno Nonna", slogan: "Masa madre al horno de leña", tagline: "Pizzas y pastas", specialty: "Pizza al horno de leña", city: "Bucaramanga", address: "Carrera 35 # 48-10" },
    photos: { hero: p("pizzeria", "a"), hero2: p("pizzeria", "b"), step1: p("pizzeria", "bg"), step2: p("pizzeria", "a"), step3: p("pizzeria", "c"), expand: p("pizzeria", "bg"), facade: p("pizzeria", "bg") },
    texts: { heroLead: "Masa de 48 horas, tomate italiano y **leña de verdad**. Elige el tamaño y los ingredientes.", marquee: "Masa madre, Horno de leña, Mozzarella fresca, Pasta hecha en casa", step1Title: "El horno", step1Text: "A 450 grados: noventa segundos por pizza.", step2Title: "La masa", step2Text: "Cuarenta y ocho horas de reposo, borde aireado.", step3Title: "La mesa", step3Text: "Al centro, para que todos agarren.", expandTitle: "Leña, masa\ny *noventa segundos*", expandText: "No tenemos más secretos: buena harina, buen tomate y un horno que nunca se apaga.", featTitle: "Las de siempre", comboTitle: "Promos de la nonna" },
    menu: [
      cat("Pizzas", [["Diávola", 38000, "Pepperoni, mozzarella, albahaca y picante suave.", { img: p("pizzeria", "a"), tag: "La más pedida", options: [size(["Personal", 24000], ["Mediana", 38000], ["Familiar", 56000]), pick("borde", "Borde", 1, 1, "Tradicional", ["Relleno de queso", 7000]), pick("extra", "Ingredientes extra", 0, 5, ["Champiñones", 4000], ["Tocineta", 5000], ["Aceitunas", 3000], ["Doble queso", 6000])] }], ["Margarita", 34000, "Tomate, mozzarella fresca y albahaca.", { options: [size(["Personal", 21000], ["Mediana", 34000], ["Familiar", 49000])] }], ["Mitad y mitad", 44000, "Elige dos sabores.", { options: [pick("mitad", "Elige dos sabores", 2, 2, "Diávola", "Margarita", "Hawaiana", "Cuatro quesos", "Vegetariana")] }]]),
      cat("Pastas", [["Lasaña de la casa", 36000, "Ragú de res, bechamel y queso gratinado.", { img: p("pizzeria", "b") }], ["Espagueti pomodoro", 29000], ["Ravioles de ricotta", 34000]]),
      cat("Antipasti", [["Bruschettas", 22000, "Tres unidades con tomate y albahaca.", { img: p("pizzeria", "c") }], ["Pan de ajo", 12000]]),
      cat("Promos", [["Promo familiar", 78000, "Pizza familiar, pan de ajo y gaseosa de litro y medio.", { options: [pick("sabor", "Sabor de la pizza", 1, 2, "Diávola", "Margarita", "Hawaiana")] }]]),
    ],
    featured: ["diavola", "lasana-de-la-casa", "bruschettas", "margarita"], combos: "promos",
  },
  {
    id: "saludable", name: "Saludable", tagline: "Verde y fresco", niches: ["Ensaladas", "Vegano", "Jugos"], scheme: "light",
    vars: { bg: "#F4FBF5", fg: "#16332A", card: "#FFFFFF", card2: "#E4F3E8", border: "#C8E1D0", muted: "#537064", primary: "#1C7C4C", accent: "#9A6A12", ink: "#143227", inkFg: "#F0FAF3" },
    head: "Outfit", body: "Outfit", radius: 24, upper: false, hero: "plate", list: "vitrine", rail: "flat",
    brand: { name: "Raíz Viva", slogan: "Nutrición real y sabor fresco", tagline: "Bowls, wraps y jugos", specialty: "Comida saludable", city: "Medellín", address: "Carrera 37 # 8A-22" },
    photos: { hero: p("saludable", "a"), hero2: p("saludable", "b"), step1: p("saludable", "bg"), step2: p("saludable", "b"), step3: p("saludable", "c"), expand: p("saludable", "a"), facade: p("saludable", "bg") },
    texts: { heroLead: "Bowls, wraps y jugos hechos al momento. **Arma el tuyo** con lo que te gusta.", marquee: "Hecho al momento, Sin conservantes, Opción vegana, Proteína a elección", step1Title: "Verde de verdad", step1Text: "Hojas y vegetales de huertas cercanas.", step2Title: "Ármalo a tu gusto", step2Text: "Base, proteína y aderezo: tú decides.", step3Title: "Con energía", step3Text: "Ligero, completo y listo para seguir.", expandTitle: "Come bien\n*sin complicarte*", expandText: "Salmón, quinua, edamames y aguacate. Todo lo que tu cuerpo pide en un solo bowl.", featTitle: "Los más frescos", comboTitle: "Arma el tuyo" },
    menu: [
      cat("Bowls y ensaladas", [["Bowl de salmón", 38000, "Quinua, edamames, espinaca y aguacate.", { img: p("saludable", "a"), tag: "Alto en proteína" }], ["Ensalada verde", 24000, "Hojas, pepino, manzana y semillas."], ["Bowl vegano", 27000, "Garbanzo, batata y tahini.", { tag: "Vegano" }]]),
      cat("Wraps", [["Wrap de pollo y aguacate", 23000, "Tortilla integral y verduras crocantes.", { img: p("saludable", "b") }], ["Wrap de falafel", 22000, undefined, { tag: "Vegano" }]]),
      cat("Arma el tuyo", [["Tu bowl", 29000, "Elige base, proteína, toppings y aderezo.", { options: [pick("base", "Base", 1, 1, "Quinua", "Arroz integral", "Hojas verdes"), pick("proteina", "Proteína", 1, 1, "Pollo", "Tofu", ["Salmón", 9000]), pick("topping", "Toppings", 1, 4, "Aguacate", "Edamames", "Zanahoria", "Maíz", "Champiñones"), pick("aderezo", "Aderezo", 1, 1, "Tahini", "Miel mostaza", "Limón")] }]]),
      cat("Jugos", [["Jugo verde", 13000, "Espinaca, manzana, pepino y limón.", { img: p("saludable", "c") }], ["Naranja y jengibre", 12000], ["Batido de proteína", 17000]]),
    ],
    featured: ["bowl-de-salmon", "wrap-de-pollo-y-aguacate", "jugo-verde", "bowl-vegano"], combos: "arma-el-tuyo",
  },
  {
    id: "gourmet", name: "Gourmet", tagline: "Menú degustación", niches: ["Alta cocina", "Hotel", "Degustación"], scheme: "dark",
    vars: { bg: "#111214", fg: "#F5EEDF", card: "#1A1B1F", card2: "#24262B", border: "#3A3831", muted: "#B5AE9F", primary: "#D8B24A", accent: "#E6CB82", ink: "#08090A", inkFg: "#F5EEDF" },
    head: "Cormorant Garamond", body: "Onest", radius: 4, upper: false, hero: "split", list: "columns", rail: "photo",
    brand: { name: "Casa Ámbar", slogan: "Alta cocina en cada tiempo", tagline: "Menú degustación", specialty: "Alta cocina", city: "Bogotá", address: "Carrera 4 # 26B-10" },
    photos: { hero: p("gourmet", "a"), hero2: p("gourmet", "b"), step1: p("gourmet", "bg"), step2: p("gourmet", "b"), step3: p("gourmet", "c"), expand: p("gourmet", "a"), facade: p("gourmet", "bg") },
    texts: { heroLead: "Siete tiempos, un relato. Reserva tu mesa y déjanos el resto.", marquee: "Siete tiempos, Maridaje, Producto de origen, Mesa del chef", step1Title: "La llegada", step1Text: "Luz baja, copa servida y la noche por delante.", step2Title: "Los tiempos", step2Text: "Siete platos que cambian con la temporada.", step3Title: "El maridaje", step3Text: "Vinos elegidos para cada momento.", expandTitle: "Res madurada,\n*trufa y oro*", expandText: "El quinto tiempo de la casa: lomo madurado, jugo reducido y trufa negra.", featTitle: "De esta temporada", comboTitle: "Menú degustación" },
    menu: [
      cat("Primeros tiempos", [["Vieiras y trufa", 72000, "Vieiras selladas, mantequilla avellanada y trufa negra.", { img: p("gourmet", "b") }], ["Ostra y manzana", 38000], ["Consomé de hongos", 34000]]),
      cat("Tiempos principales", [["Lomo madurado y oro", 98000, "Jugo reducido, trufa y brotes.", { img: p("gourmet", "a"), tag: "Firma del chef", options: [TERM] }], ["Pesca de línea", 84000, "Beurre blanc y caviar cítrico."], ["Cordero y ciruela", 88000]]),
      cat("Menú degustación", [["Siete tiempos", 290000, "Precio por persona. Se sirve a toda la mesa.", { options: [pick("maridaje", "Maridaje", 1, 1, "Sin maridaje", ["Clásico", 140000], ["Sin alcohol", 80000])] }]]),
      cat("Cava", [["Copa de reserva", 48000, undefined, { img: p("gourmet", "c") }], ["Champaña por copa", 72000]]),
    ],
    featured: ["lomo-madurado-y-oro", "vieiras-y-trufa", "copa-de-reserva", "pesca-de-linea"], combos: "menu-degustacion",
  },
];
/** A dish without its own `img` uses `public/t/d/<template id>-<dish id>.webp` (the dish id is the slug of its name). */
export const TEMPLATES: Template[] = BASE.map((t) => ({ ...t, menu: t.menu.map((c) => ({ ...c, items: c.items.map((d) => ({ ...d, img: d.img ?? `/t/d/${t.id}-${d.id}.webp` })) })) }));
export const TEMPLATE_IDS = TEMPLATES.map((t) => t.id) as [TemplateId, ...TemplateId[]];
export const template = (id: string | null | undefined): Template => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0]!;

/** Sample prices are written in Colombian pesos; other countries get a sensible round amount in cents. */
export function samplePrice(cop: number, currency: Currency): number {
  if (currency === "COP" || !cop) return cop;
  const [div, step] = ({ EUR: [2600, 50], USD: [2900, 50], MXN: [190, 500], BRL: [700, 100] } as const)[currency];
  return Math.max(step, Math.round((cop / div) * 100 / step) * step);
}

/* ---------- look ---------- */
export const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
export const ratio = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const onColor = (c: string) => (ratio(c, "#FFFFFF") >= 4 ? "#FFFFFF" : "#141110");
/** Variables the stylesheet uses. `primary` and `accent` can be the restaurant's own. */
export function templateCss(t: Template, own: { primary?: string; accent?: string } = {}, scope = '[data-theme="marca"]'): string {
  const v = t.vars, primary = own.primary || v.primary, accent = own.accent || v.accent;
  const mix = (a: string, b: string, k: number) => `color-mix(in srgb, ${a} ${100 - k}%, ${b})`;
  const common = `--primary:${primary};--primary-hover:${mix(primary, "#000", 16)};--primary-foreground:${onColor(primary)};--gold:${accent};--radius:${t.radius}px;--font-h:"${t.head}";--font-b:"${t.body}";--font-display:"${t.head}",system-ui,sans-serif;--font-head:"${t.head}",system-ui,sans-serif;--font-sans:"${t.body}",system-ui,sans-serif;--caps:${t.upper ? "uppercase" : "none"};`;
  // A very dark brand colour disappears on the dark theme, and a very light one on the light theme.
  const readable = (bg: string) => (ratio(primary, bg) >= 3 ? primary : lum(bg) < 0.2 ? mix(primary, "#fff", 55) : mix(primary, "#000", 45));
  return `${scope}{${common}--link:${readable(v.bg)};--background:${v.bg};--foreground:${v.fg};--card:${v.card};--card2:${v.card2};--border:${v.border};--muted-foreground:${v.muted};--amber:${accent};--ink:${v.ink};--ink-fg:${v.inkFg};--ink-2:${mix(v.ink, v.inkFg, 8)};--ink-muted:${mix(v.inkFg, v.ink, 32)};--page-bg:${v.bg};--glass:color-mix(in srgb, ${v.card} 90%, transparent);color-scheme:${t.scheme}}`
    + (scope === '[data-theme="marca"]' ? `[data-theme="dark"]{${common}--link:${readable("#141110")}}[data-theme="light"]{${common}--link:${readable("#FFFFFF")}}` : "");
}
