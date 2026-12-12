import type { Locale } from "@/lib/i18n/config";

export const brandFontSubsets = ["latin", "latin-ext", "cyrillic", "cyrillic-ext"] as const;

const brandContacts: {
  phone: string | null;
  address: string | null;
  workingHours: string | null;
  email: string | null;
} = {
  phone: null,
  address: null,
  workingHours: null,
  email: null,
};

const brandSocial: { instagram: string; telegram: string | null } = {
  instagram: "https://www.instagram.com/beqasam_vodiy/",
  telegram: null,
};

export const brandConfig = {
  name: "BEQASAM VODIY",
  slogan: {
    uz: "Vodiydan butun O‘zbekistonga!",
    ru: "Из долины — всему Узбекистану!",
  },
  logo: {
    src: "/brand/beqasam-vodiy-mark-placeholder.svg",
    status: "placeholder",
    alt: {
      uz: "BEQASAM VODIY vaqtinchalik belgisi",
      ru: "Временный знак BEQASAM VODIY",
    },
  },
  heroArtwork: {
    src: "/brand/chapan-illustration-placeholder.svg",
    status: "placeholder",
  },
  contacts: brandContacts,
  social: brandSocial,
  seo: {
    title: {
      uz: "BEQASAM VODIY — o‘zbek milliy choponlari",
      ru: "BEQASAM VODIY — узбекские национальные чапаны",
    },
    description: {
      uz: "BEQASAM VODIY — o‘zbek milliy choponlariga ixtisoslashgan brend. Brend materiallari va tasdiqlangan katalog tayyorlanmoqda.",
      ru: "BEQASAM VODIY — бренд узбекских национальных чапанов. Материалы бренда и утверждённый каталог готовятся.",
    },
    previewRobots: { index: false, follow: true },
    liveRobots: { index: true, follow: true },
  },
  palette: {
    deepEmerald: "#102C21",
    heritageGreen: "#1E4937",
    antiqueGold: "#C3A269",
    ivory: "#F7F3EA",
    warmSand: "#E9E0CE",
    ink: "#242820",
    burgundy: "#782F40",
  },
  typography: {
    display: "Cormorant Garamond",
    interface: "Manrope",
    subsets: brandFontSubsets,
    displayWeights: ["300", "400", "500", "600"],
    displayStyles: ["normal", "italic"],
    license: "SIL Open Font License 1.1",
  },
  localization: {
    defaultLocale: "uz",
    locales: ["uz", "ru"],
    uzbekScript: "Latin",
  },
  publicPages: {
    home: "active",
    catalog: "preview-data",
    about: "draft",
    delivery: "draft",
    returns: "draft",
    contact: "partial",
    privacy: "draft",
    terms: "draft",
    videoReviews: "placeholder",
  },
  preview: {
    active: true,
    logoIsTemporary: true,
    photographyIsTemporary: true,
    commercialTermsConfirmed: false,
  },
} as const;

export const brandContent: Record<
  Locale,
  {
    previewNotice: string;
    heroEyebrow: string;
    heroDescription: string;
    catalogCta: string;
    instagramCta: string;
    illustrationLabel: string;
    collectionsEyebrow: string;
    collectionsTitle: string;
    womenTitle: string;
    womenDescription: string;
    menTitle: string;
    menDescription: string;
    placeholderLabel: string;
    popularTitle: string;
    popularDescription: string;
    newTitle: string;
    newDescription: string;
    heritageEyebrow: string;
    heritageTitle: string;
    heritageDescription: string;
    videoTitle: string;
    videoDescription: string;
    aboutEyebrow: string;
    aboutTitle: string;
    aboutDescription: string;
    aboutCta: string;
    contactEyebrow: string;
    contactTitle: string;
    contactDescription: string;
    instagramLabel: string;
    contactPending: string;
    brandDescription: string;
    draftLabel: string;
    draftAbout: string;
    draftDelivery: string;
    draftReturns: string;
    draftPrivacy: string;
    draftTerms: string;
    videoPlaceholder: string;
  }
> = {
  uz: {
    previewNotice:
      "Brend konsepti: belgi va suratlar vaqtinchalik. Demosidagi mahsulotlar va narxlar haqiqiy katalog yoki taklif emas; aloqa va savdo shartlari tasdiqlanmagan.",
    heroEyebrow: "O‘zbek milliy choponlari",
    heroDescription:
      "BEQASAM VODIY — o‘zbek milliy choponlariga ixtisoslashgan brend. Tasdiqlangan kolleksiya va suratlar tayyorlanmoqda.",
    catalogCta: "Katalogni ko‘rish",
    instagramCta: "Instagram sahifasi",
    illustrationLabel: "Vaqtinchalik chapon illyustratsiyasi — mahsulot fotosurati emas",
    collectionsEyebrow: "Katalog bo‘limlari",
    collectionsTitle: "Choponlar katalogi",
    womenTitle: "Ayollar choponlari",
    womenDescription: "Ayollar uchun bo‘lim. Mahsulotlar va suratlar keyinroq tasdiqlangan katalog bilan to‘ldiriladi.",
    menTitle: "Erkaklar choponlari",
    menDescription: "Erkaklar uchun bo‘lim. Mahsulotlar va suratlar keyinroq tasdiqlangan katalog bilan to‘ldiriladi.",
    placeholderLabel: "Vaqtinchalik maket",
    popularTitle: "Ommabop modellar",
    popularDescription: "Bu yerda faqat tasdiqlangan katalogdagi modellar ko‘rsatiladi.",
    newTitle: "Yangi modellar",
    newDescription: "Yangi kolleksiya haqidagi ma’lumotlar brend tomonidan tasdiqlangach qo‘shiladi.",
    heritageEyebrow: "Milliy meros",
    heritageTitle: "Chopon — o‘zbek milliy kiyimining bir qismi.",
    heritageDescription:
      "Ushbu bo‘lim BEQASAM VODIY tasdiqlagan matn, surat va video materiallari bilan to‘ldiriladi.",
    videoTitle: "Mahsulot videolari",
    videoDescription: "Video sharhlar uchun joy. Hozircha mijoz tomonidan tasdiqlangan video taqdim etilmagan.",
    aboutEyebrow: "Brend haqida",
    aboutTitle: "BEQASAM VODIY",
    aboutDescription: "O‘zbek milliy choponlariga ixtisoslashgan brend.",
    aboutCta: "Brend haqida",
    contactEyebrow: "Aloqa",
    contactTitle: "Bog‘lanish",
    contactDescription: "Rasmiy Instagram sahifasi buyurtmachi tomonidan ko‘rsatildi. Telefon, manzil va ish vaqti taqdim etilmagan.",
    instagramLabel: "Instagram",
    contactPending: "Ma’lumot kutilmoqda",
    brandDescription: "O‘zbek milliy choponlariga ixtisoslashgan brend.",
    draftLabel: "Tasdiqlanmagan ma’lumot",
    draftAbout: "Brend tarixi, ishlab chiqarish, materiallar va boshqa tafsilotlar egasi tomonidan tasdiqlangach kiritiladi.",
    draftDelivery: "Yetkazib berish hududlari, muddatlari va narxi buyurtmachi tomonidan taqdim etilgach e’lon qilinadi.",
    draftReturns: "Qaytarish va almashtirish qoidalari tasdiqlanib, huquqiy ko‘rikdan o‘tgach e’lon qilinadi.",
    draftPrivacy: "Maxfiylik siyosatining yakuniy matni yurisdiksiya va haqiqiy ma’lumotlar oqimiga muvofiq tasdiqlanishi kerak.",
    draftTerms: "Savdo shartlari, to‘lov va buyurtma qoidalari tasdiqlangach e’lon qilinadi.",
    videoPlaceholder: "Vaqtinchalik video maydoni",
  },
  ru: {
    previewNotice:
      "Концепт бренда: знак и изображения временные. Демо-товары и цены не являются реальным каталогом или предложением; контакты и условия продаж не подтверждены.",
    heroEyebrow: "Узбекские национальные чапаны",
    heroDescription:
      "BEQASAM VODIY — бренд, специализирующийся на узбекских национальных чапанах. Утверждённая коллекция и фотографии готовятся.",
    catalogCta: "Перейти в каталог",
    instagramCta: "Страница в Instagram",
    illustrationLabel: "Временная иллюстрация чапана — не фотография товара",
    collectionsEyebrow: "Разделы каталога",
    collectionsTitle: "Каталог чапанов",
    womenTitle: "Женские чапаны",
    womenDescription: "Раздел женских моделей. Наполнение появится после утверждения каталога и фотографий.",
    menTitle: "Мужские чапаны",
    menDescription: "Раздел мужских моделей. Наполнение появится после утверждения каталога и фотографий.",
    placeholderLabel: "Временный макет",
    popularTitle: "Популярные модели",
    popularDescription: "Здесь появятся модели из каталога, утверждённого брендом.",
    newTitle: "Новые модели",
    newDescription: "Информация о новых коллекциях появится после подтверждения брендом.",
    heritageEyebrow: "Национальное наследие",
    heritageTitle: "Чапан — часть узбекской национальной одежды.",
    heritageDescription:
      "Раздел будет дополнен текстами, фотографиями и видео, утверждёнными BEQASAM VODIY.",
    videoTitle: "Видео о товарах",
    videoDescription: "Место для видеообзоров. Утверждённые заказчиком видеоматериалы пока не предоставлены.",
    aboutEyebrow: "О бренде",
    aboutTitle: "BEQASAM VODIY",
    aboutDescription: "Бренд, специализирующийся на узбекских национальных чапанах.",
    aboutCta: "О бренде",
    contactEyebrow: "Связь",
    contactTitle: "Контакты",
    contactDescription: "Официальная страница Instagram указана заказчиком. Телефон, адрес и график работы не предоставлены.",
    instagramLabel: "Instagram",
    contactPending: "Информация ожидается",
    brandDescription: "Бренд узбекских национальных чапанов.",
    draftLabel: "Информация не подтверждена",
    draftAbout: "История бренда, производство, материалы и другие сведения будут добавлены после подтверждения владельцем.",
    draftDelivery: "Регионы, сроки и стоимость доставки будут опубликованы после получения условий от заказчика.",
    draftReturns: "Правила возврата и обмена будут опубликованы после подтверждения и юридической проверки.",
    draftPrivacy: "Окончательный текст политики конфиденциальности должен соответствовать юрисдикции и фактическим потокам данных.",
    draftTerms: "Условия продаж, оплаты и оформления заказов будут опубликованы после подтверждения.",
    videoPlaceholder: "Временная область для видео",
  },
};

export function getBrandContent(locale: Locale) {
  return brandContent[locale];
}
