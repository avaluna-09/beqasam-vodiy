import type { Category, Product, ProductVariant, StoreSettings } from "@/types";

/**
 * DEMO seed data. Clearly labeled demo content used when Supabase is not
 * configured. Photos are Unsplash-licensed placeholders, NOT real inventory.
 * The store owner replaces all of this via the admin panel.
 */

export const demoCategories: Category[] = [
  { id: "w-dresses", slug: "dresses", gender: "women", name_ru: "Платья", name_uz: "Koʻylaklar", sort_order: 1, is_active: true },
  { id: "w-suits", slug: "suits", gender: "women", name_ru: "Костюмы", name_uz: "Kostyumlar", sort_order: 2, is_active: true },
  { id: "w-tshirts", slug: "tshirts", gender: "women", name_ru: "Футболки", name_uz: "Futbolkalar", sort_order: 3, is_active: true },
  { id: "w-trousers", slug: "trousers", gender: "women", name_ru: "Брюки", name_uz: "Shimlar", sort_order: 4, is_active: true },
  { id: "w-outerwear", slug: "outerwear", gender: "women", name_ru: "Верхняя одежда", name_uz: "Ustki kiyim", sort_order: 5, is_active: true },
  { id: "w-knitwear", slug: "knitwear", gender: "women", name_ru: "Трикотаж", name_uz: "Trikotaj", sort_order: 6, is_active: true },
  { id: "m-tshirts", slug: "tshirts", gender: "men", name_ru: "Футболки", name_uz: "Futbolkalar", sort_order: 1, is_active: true },
  { id: "m-shirts", slug: "shirts", gender: "men", name_ru: "Рубашки", name_uz: "Koʻylaklar", sort_order: 2, is_active: true },
  { id: "m-trousers", slug: "trousers", gender: "men", name_ru: "Брюки", name_uz: "Shimlar", sort_order: 3, is_active: true },
  { id: "m-suits", slug: "suits", gender: "men", name_ru: "Костюмы", name_uz: "Kostyumlar", sort_order: 4, is_active: true },
  { id: "m-outerwear", slug: "outerwear", gender: "men", name_ru: "Верхняя одежда", name_uz: "Ustki kiyim", sort_order: 5, is_active: true },
  { id: "m-knitwear", slug: "knitwear", gender: "men", name_ru: "Трикотаж", name_uz: "Trikotaj", sort_order: 6, is_active: true },
];

const CHAMPAGNE = { name: "Шампань", hex: "#D5C2A3" };
const GRAPHITE = { name: "Графит", hex: "#3A3A3A" };
const BLACK = { name: "Чёрный", hex: "#1A1A1A" };
const IVORY = { name: "Айвори", hex: "#F3EEE7" };
const CAMEL = { name: "Кэмел", hex: "#B99B72" };
const BEIGE = { name: "Бежевый", hex: "#C9BBA4" };
const WHITE = { name: "Белый", hex: "#F5F2EC" };
const BLUE = { name: "Голубой", hex: "#A9BCC9" };
const NAVY = { name: "Тёмно-синий", hex: "#232B3A" };

interface SeedSpec {
  id: string;
  slug: string;
  name_ru: string;
  name_uz: string;
  description_ru: string;
  description_uz: string;
  category_id: string;
  gender: "women" | "men";
  price: number;
  sale?: number;
  featured?: boolean;
  images: { url: string; alt_ru: string; alt_uz: string }[];
  colors: { name: string; hex: string }[];
  sizes: string[];
  stock: number[]; // per size, per first color; other colors derived
  daysAgo: number;
}

const specs: SeedSpec[] = [
  {
    id: "p-w-dress", slug: "silk-slip-dress",
    name_ru: "Шёлковое платье-комбинация", name_uz: "Ipak koʻylak-kombinatsiya",
    description_ru: "Платье-комбинация из струящегося шёлка с регулируемыми бретелями и косым кроем. Мягкий блеск ткани и свободная посадка — для вечерних образов и многослойных комплектов.",
    description_uz: "Sozlanadigan askichli va qiya bichimli oqar ipakdan koʻylak-kombinatsiya. Matoning yumshoq yaltirashi va erkin oʻtirishi — kechki obrazlar va koʻp qatlamli komplektlar uchun.",
    category_id: "w-dresses", gender: "women", price: 489000, featured: true,
    images: [
      { url: "/images/p-w-dress.jpg", alt_ru: "Шёлковое платье-комбинация", alt_uz: "Ipak koʻylak-kombinatsiya" },
      { url: "/images/detail-1.jpg", alt_ru: "Детали ткани", alt_uz: "Mato detallari" },
    ],
    colors: [CHAMPAGNE, GRAPHITE], sizes: ["XS", "S", "M", "L"], stock: [3, 5, 4, 2], daysAgo: 2,
  },
  {
    id: "p-w-suit", slug: "tailored-trouser-suit",
    name_ru: "Брючный костюм прямого кроя", name_uz: "Toʻgʻri bichimli shim kostyumi",
    description_ru: "Костюм из костюмной шерсти: удлинённый жакет на одной пуговице и прямые брюки со стрелками. Чёткая линия плеч, посадка по фигуре без скованности.",
    description_uz: "Kostyum junidan kostyum: bitta tugmali uzaytirilgan jaket va strelkali toʻgʻri shim. Yelkaning aniq chizigʻi, siqmasdan figuraga mos oʻtirish.",
    category_id: "w-suits", gender: "women", price: 899000,
    images: [
      { url: "/images/p-w-suit.jpg", alt_ru: "Брючный костюм прямого кроя", alt_uz: "Toʻgʻri bichimli shim kostyumi" },
      { url: "/images/detail-2.jpg", alt_ru: "Костюм на вешалке", alt_uz: "Ilgakdagi kostyum" },
    ],
    colors: [GRAPHITE, BLACK], sizes: ["XS", "S", "M", "L"], stock: [2, 4, 3, 0], daysAgo: 5,
  },
  {
    id: "p-w-tee", slug: "essential-cotton-tee",
    name_ru: "Футболка Essential из хлопка", name_uz: "Essential paxta futbolkasi",
    description_ru: "Базовая футболка из плотного хлопка 220 г/м² с усиленным воротом. Держит форму после стирок, не просвечивает. Основа повседневного гардероба.",
    description_uz: "220 g/m² zich paxtadan, mustahkamlangan yoqali asosiy futbolka. Yuvishdan keyin shaklini saqlaydi, koʻrinmaydi. Kundalik garderob asosi.",
    category_id: "w-tshirts", gender: "women", price: 189000,
    images: [
      { url: "/images/p-w-tee.jpg", alt_ru: "Футболка Essential", alt_uz: "Essential futbolkasi" },
      { url: "/images/detail-3.jpg", alt_ru: "Футболки на вешалках", alt_uz: "Ilgaklardagi futbolkalar" },
    ],
    colors: [IVORY, BLACK], sizes: ["XS", "S", "M", "L", "XL"], stock: [6, 10, 12, 7, 3], daysAgo: 1,
  },
  {
    id: "p-w-trousers", slug: "wide-leg-pleated-trousers",
    name_ru: "Широкие брюки с защипами", name_uz: "Burmalı keng shim",
    description_ru: "Широкие брюки с высокой посадкой и защипами у пояса. Струящаяся ткань, боковые карманы, длина в пол. Сочетаются с футболками и жакетами.",
    description_uz: "Belbogʻida burmali baland oʻtirishli keng shim. Oqar mato, yon choʻntaklar, polgacha uzunlik. Futbolka va jaketlar bilan mos keladi.",
    category_id: "w-trousers", gender: "women", price: 429000,
    images: [{ url: "/images/p-w-trousers.jpg", alt_ru: "Широкие брюки с защипами", alt_uz: "Burmalı keng shim" }],
    colors: [GRAPHITE, BEIGE], sizes: ["XS", "S", "M", "L"], stock: [3, 6, 5, 2], daysAgo: 8,
  },
  {
    id: "p-w-coat", slug: "oversize-wool-coat",
    name_ru: "Шерстяное пальто oversize", name_uz: "Oversize jun palto",
    description_ru: "Пальто свободного силуэта из шерсти с добавлением кашемира. Спущенная линия плеча, скрытая застёжка, глубокие карманы. Главная вещь холодного сезона.",
    description_uz: "Kashemir qoʻshimchali jundan erkin siluetli palto. Tushirilgan yelka chizigʻi, yashirin tugma, chuqur choʻntaklar. Sovuq mavsumning asosiy buyumi.",
    category_id: "w-outerwear", gender: "women", price: 1290000, sale: 1090000, featured: true,
    images: [
      { url: "/images/p-w-coat.jpg", alt_ru: "Шерстяное пальто oversize", alt_uz: "Oversize jun palto" },
      { url: "/images/women-editorial.jpg", alt_ru: "Образ с пальто", alt_uz: "Palto bilan obraz" },
    ],
    colors: [CAMEL, GRAPHITE], sizes: ["S", "M", "L"], stock: [2, 3, 1], daysAgo: 3,
  },
  {
    id: "p-w-knit", slug: "cashmere-crewneck-sweater",
    name_ru: "Кашемировый свитер", name_uz: "Kashemir sviteri",
    description_ru: "Свитер из 100% кашемира тонкой вязки с круглым вырезом. Лёгкий, тёплый, не колется. Носится самостоятельно и под жакет.",
    description_uz: "Ingichka toʻqilgan 100% kashemirdan dumaloq yoqali sviter. Yengil, issiq, qichimaydi. Mustaqil va jaket ostida kiyiladi.",
    category_id: "w-knitwear", gender: "women", price: 649000,
    images: [{ url: "/images/p-w-knit.jpg", alt_ru: "Кашемировый свитер", alt_uz: "Kashemir sviteri" }],
    colors: [IVORY, CHAMPAGNE], sizes: ["XS", "S", "M", "L"], stock: [4, 5, 4, 2], daysAgo: 12,
  },
  {
    id: "p-m-tee", slug: "premium-heavy-tee",
    name_ru: "Футболка Premium плотного хлопка", name_uz: "Zich paxtali Premium futbolka",
    description_ru: "Мужская футболка прямого кроя из хлопка 240 г/м². Плотный ворот, двойные швы, посадка без облегания. База, которая выглядит дорого.",
    description_uz: "240 g/m² paxtadan toʻgʻri bichimli erkaklar futbolkasi. Zich yoqa, ikki qavat choklar, siqmasdan oʻtirish. Qimmat koʻrinadigan asos.",
    category_id: "m-tshirts", gender: "men", price: 199000,
    images: [
      { url: "/images/p-m-tee.jpg", alt_ru: "Футболка Premium", alt_uz: "Premium futbolka" },
      { url: "/images/detail-3.jpg", alt_ru: "Футболки на вешалках", alt_uz: "Ilgaklardagi futbolkalar" },
    ],
    colors: [BLACK, IVORY, GRAPHITE], sizes: ["S", "M", "L", "XL", "XXL"], stock: [8, 12, 10, 6, 2], daysAgo: 1,
  },
  {
    id: "p-m-shirt", slug: "relaxed-oxford-shirt",
    name_ru: "Рубашка Oxford свободного кроя", name_uz: "Oversize Oxford koʻylagi",
    description_ru: "Рубашка из хлопка Oxford с воротником на пуговицах и слегка удлинённой спинкой. Носится навыпуск и под пиджак. Универсальная вещь гардероба.",
    description_uz: "Tugmali yoqali va biroz uzaytirilgan orqali Oxford paxtasidan koʻylak. Koʻylak ustidan va pidjak ostida kiyiladi. Garderobning universal buyumi.",
    category_id: "m-shirts", gender: "men", price: 379000, featured: true,
    images: [
      { url: "/images/p-m-shirt.jpg", alt_ru: "Рубашка Oxford", alt_uz: "Oxford koʻylagi" },
      { url: "/images/detail-1.jpg", alt_ru: "Детали ткани", alt_uz: "Mato detallari" },
    ],
    colors: [WHITE, BLUE], sizes: ["S", "M", "L", "XL"], stock: [5, 7, 6, 3], daysAgo: 4,
  },
  {
    id: "p-m-trousers", slug: "tailored-crease-trousers",
    name_ru: "Брюки со стрелками", name_uz: "Strelkali shim",
    description_ru: "Брюки из костюмной ткани со стрелками и средней посадкой. Зауженный книзу силуэт, боковые карманы, аккуратная линия пояса.",
    description_uz: "Strelkali va oʻrta oʻtirishli kostyum matosidan shim. Pastga toraygan siluet, yon choʻntaklar, belbogʻning ozoda chizigʻi.",
    category_id: "m-trousers", gender: "men", price: 459000,
    images: [{ url: "/images/p-m-trousers.jpg", alt_ru: "Брюки со стрелками", alt_uz: "Strelkali shim" }],
    colors: [GRAPHITE, BLACK], sizes: ["S", "M", "L", "XL"], stock: [4, 6, 5, 2], daysAgo: 9,
  },
  {
    id: "p-m-suit", slug: "modern-cut-suit",
    name_ru: "Костюм современного кроя", name_uz: "Zamonaviy bichimli kostyum",
    description_ru: "Двубортный костюм из шерсти с мягкой линией плеча. Пиджак на двух пуговицах и брюки со стрелками. Для деловых встреч и вечерних выходов.",
    description_uz: "Yumshoq yelka chizigʻli jundan ikki qatorli kostyum. Ikki tugmali pidjak va strelkali shim. Ish uchrashuvlari va kechki chiqishlar uchun.",
    category_id: "m-suits", gender: "men", price: 1190000, featured: true,
    images: [
      { url: "/images/p-m-suit.jpg", alt_ru: "Костюм современного кроя", alt_uz: "Zamonaviy bichimli kostyum" },
      { url: "/images/men-editorial.jpg", alt_ru: "Образ с костюмом", alt_uz: "Kostyum bilan obraz" },
    ],
    colors: [GRAPHITE, NAVY], sizes: ["S", "M", "L", "XL"], stock: [2, 3, 2, 1], daysAgo: 6,
  },
  {
    id: "p-m-jacket", slug: "wool-overshirt-jacket",
    name_ru: "Шерстяная куртка-рубашка", name_uz: "Jun koʻylak-kurtka",
    description_ru: "Куртка-рубашка из плотной шерсти с накладными карманами. Носится как лёгкая куртка поверх футболки или свитера. Идеальна для межсезонья.",
    description_uz: "Ustma choʻntakli zich jundan koʻylak-kurtka. Futbolka yoki sviter ustidan yengil kurtka sifatida kiyiladi. Mavsumlararo davr uchun ideal.",
    category_id: "m-outerwear", gender: "men", price: 749000,
    images: [{ url: "/images/p-m-jacket.jpg", alt_ru: "Шерстяная куртка-рубашка", alt_uz: "Jun koʻylak-kurtka" }],
    colors: [CAMEL, GRAPHITE], sizes: ["M", "L", "XL"], stock: [3, 4, 0], daysAgo: 7,
  },
  {
    id: "p-m-knit", slug: "merino-crewneck-jumper",
    name_ru: "Джемпер из мериноса", name_uz: "Merino jumperi",
    description_ru: "Джемпер из мериносовой шерсти 12-го класса вязки. Тонкий, гладкий, держит тепло без объёма. Базовый слой для холодного сезона.",
    description_uz: "12-toʻqish sinfidagi merino junidan jumper. Ingichka, silliq, hajmsiz issiqlikni saqlaydi. Sovuq mavsum uchun asosiy qatlam.",
    category_id: "m-knitwear", gender: "men", price: 549000,
    images: [
      { url: "/images/p-m-knit.jpg", alt_ru: "Джемпер из мериноса", alt_uz: "Merino jumperi" },
      { url: "/images/detail-2.jpg", alt_ru: "Трикотаж на вешалке", alt_uz: "Ilgakdagi trikotaj" },
    ],
    colors: [IVORY, GRAPHITE], sizes: ["S", "M", "L", "XL"], stock: [5, 6, 4, 2], daysAgo: 10,
  },
];

function buildVariants(spec: SeedSpec): ProductVariant[] {
  const variants: ProductVariant[] = [];
  let n = 0;
  for (const color of spec.colors) {
    spec.sizes.forEach((size, i) => {
      n += 1;
      // second color gets slightly different stock to feel real
      const base = spec.stock[i] ?? 0;
      const qty = color === spec.colors[0] ? base : Math.max(0, base - (i % 2));
      variants.push({
        id: `${spec.id}-v${n}`,
        product_id: spec.id,
        sku: `${spec.id.toUpperCase()}-${color.hex.slice(1, 4)}-${size}`,
        size,
        color_name: color.name,
        color_hex: color.hex,
        stock_quantity: qty,
      });
    });
  }
  return variants;
}

export function buildDemoProducts(): Product[] {
  const now = Date.now();
  return specs.map((spec) => {
    const created = new Date(now - spec.daysAgo * 86400000).toISOString();
    return {
      id: spec.id,
      slug: spec.slug,
      name_ru: spec.name_ru,
      name_uz: spec.name_uz,
      description_ru: spec.description_ru,
      description_uz: spec.description_uz,
      category_id: spec.category_id,
      gender: spec.gender,
      base_price_uzs: spec.price,
      sale_price_uzs: spec.sale ?? null,
      is_active: true,
      is_featured: spec.featured ?? false,
      is_demo: true,
      created_at: created,
      updated_at: created,
      images: spec.images.map((img, i) => ({
        id: `${spec.id}-img${i + 1}`,
        product_id: spec.id,
        url: img.url,
        alt_ru: img.alt_ru,
        alt_uz: img.alt_uz,
        sort_order: i,
      })),
      variants: buildVariants(spec),
      category: demoCategories.find((c) => c.id === spec.category_id),
    };
  });
}

export const demoSettings: StoreSettings = {
  tagline: "MODERN WARDROBE. TIMELESS STYLE.",
  announcement_ru: "Новая коллекция уже в каталоге · Доставка по Узбекистану",
  announcement_uz: "Yangi kolleksiya katalogda · Oʻzbekiston boʻylab yetkazib berish",
  announcement_enabled: true,
  contact_phone: "",
  telegram_url: "",
  instagram_url: "",
  business_address: "",
  working_hours: "",
  shipping_methods: [
    {
      id: "pickup",
      name_ru: "Самовывоз из бутика",
      name_uz: "Butikdan oʻzi olib ketish",
      description_ru: "Заберите заказ в бутике после подтверждения.",
      description_uz: "Buyurtmani tasdiqlangandan keyin butikdan oling.",
      fee_uzs: 0,
      is_active: true,
      sort_order: 1,
    },
    {
      id: "courier-city",
      name_ru: "Курьер по городу",
      name_uz: "Shahar boʻylab kuryer",
      description_ru: "Стоимость подтверждается менеджером после заказа.",
      description_uz: "Narx buyurtmadan keyin menejer tomonidan tasdiqlanadi.",
      fee_uzs: null,
      is_active: true,
      sort_order: 2,
    },
    {
      id: "regional",
      name_ru: "Доставка по регионам",
      name_uz: "Viloyatlarga yetkazib berish",
      description_ru: "Тариф зависит от региона и уточняется при подтверждении.",
      description_uz: "Tarif hududga bogʻliq va tasdiqlashda aniqlanadi.",
      fee_uzs: null,
      is_active: true,
      sort_order: 3,
    },
  ],
  payment_methods: [
    {
      id: "on_confirmation",
      name_ru: "По подтверждению менеджера",
      name_uz: "Menejer tasdigʻi boʻyicha",
      enabled: true,
    },
  ],
  size_guide_enabled: false,
  size_guide_ru: "",
  size_guide_uz: "",
};