import type { Lang } from "./i18n";
import { isSupabaseConfigured, supabase } from "./supabase";

export const HADITH_WINDOW_CACHE_KEY = "haqqania_hadith_window_v1";
const REFETCH_AFTER_DAYS = 23;

export type DailyWisdomItem = {
  day_slot?: number;
  kind: "hadith" | "quote";
  tag?: string;
  grade?: string;
  arabic_text?: string;
  arabic_audio_url?: string;
  urdu_audio_url?: string;
  text: Record<Lang, string>;
  source: Record<Lang, string>;
};

export type HadithWindowCache = {
  fetchedAtDay: number;
  startDay: number;
  items: DailyWisdomItem[];
};

const RAW_BUNDLED_HADITHS: Array<{
  kind: "hadith" | "quote";
  grade?: string;
  arabic_text: string;
  ur: string;
  en: string;
  source: Record<Lang, string>;
}> = [
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "مَنْ يُرِدِ اللَّهُ بِهِ خَيْرًا يُفَقِّهْهُ فِي الدِّينِ.",
    ur: "جس شخص کے ساتھ اللہ بھلائی کا ارادہ فرماتا ہے، اسے دین کی سمجھ عطا فرما دیتا ہے۔",
    en: "Whoever Allah intends goodness for, He grants them deep understanding of the religion.",
    source: { ur: "صحیح بخاری: 71", ar: "صحيح البخاري: 71", en: "Sahih al-Bukhari: 71" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ.",
    ur: "تم میں سب سے بہتر وہ ہے جو قرآن سیکھے اور سکھائے۔",
    en: "The best among you are those who learn the Quran and teach it.",
    source: { ur: "صحیح بخاری: 5027", ar: "صحيح البخاري: 5027", en: "Sahih al-Bukhari: 5027" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا، سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ.",
    ur: "جو شخص علم کی تلاش میں کسی راستے پر چلتا ہے، اللہ اس کے لیے جنت کا راستہ آسان فرما دیتا ہے۔",
    en: "Whoever treads a path seeking knowledge, Allah makes easy for them a path to Paradise.",
    source: { ur: "صحیح مسلم: 2699", ar: "صحيح مسلم: 2699", en: "Sahih Muslim: 2699" },
  },
  {
    kind: "quote",
    arabic_text: "إِذَا اشْتَقْتُ إِلَى رُؤْيَةِ الصَّالِحِينَ نَظَرْتُ فِي كُتُبِي.",
    ur: "جب مجھے سلف صالحین کی زیارت کا شوق ہوتا ہے تو میں اپنی کتابوں کا مطالعہ کرتا ہوں۔",
    en: "Whenever I long to see the righteous predecessors, I look into my books.",
    source: {
      ur: "عبد اللہ بن مبارک رحمہ اللہ",
      ar: "عبد الله بن المبارك رحمه الله",
      en: "Abdullah ibn al-Mubarak",
    },
  },
  {
    kind: "hadith",
    grade: "حسن",
    arabic_text: "طَلَبُ الْعِلْمِ فَرِيضَةٌ عَلَى كُلِّ مُسْلِمٍ.",
    ur: "علم حاصل کرنا ہر مسلمان پر فرض ہے۔",
    en: "Seeking knowledge is an obligation upon every Muslim.",
    source: { ur: "سنن ابن ماجہ: 224", ar: "سنن ابن ماجه: 224", en: "Sunan Ibn Majah: 224" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى.",
    ur: "اعمال کا دار و مدار نیتوں پر ہے، اور ہر شخص کے لیے وہی ہے جس کی اس نے نیت کی۔",
    en: "Actions are judged by intentions, and every person receives what they intended.",
    source: { ur: "صحیح بخاری: 1", ar: "صحيح البخاري: 1", en: "Sahih al-Bukhari: 1" },
  },
  {
    kind: "quote",
    arabic_text: "لَيْسَ الْعِلْمُ مَا حُفِظَ، إِنَّمَا الْعِلْمُ مَا نَفَعَ.",
    ur: "علم وہ نہیں جو محض یاد کر لیا جائے، علم وہ ہے جو نفع بخش ہو۔",
    en: "Knowledge is not merely what is memorized; true knowledge is that which brings benefit.",
    source: {
      ur: "امام شافعی رحمہ اللہ",
      ar: "الإمام الشافعي رحمه الله",
      en: "Imam al-Shafi'i",
    },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "إِذَا مَاتَ الإِنْسَانُ انْقَطَعَ عَنْهُ عَمَلُهُ إِلَّا مِنْ ثَلَاثَةٍ: صَدَقَةٍ جَارِيَةٍ، أَوْ عِلْمٍ يُنْتَفَعُ بِهِ، أَوْ وَلَدٍ صَالِحٍ يَدْعُو لَهُ.",
    ur: "جب انسان مر جاتا ہے تو اس کے اعمال منقطع ہو جاتے ہیں سوائے تین چیزوں کے: صدقہ جاریہ، نفع بخش علم، یا نیک اولاد۔",
    en: "When a person dies, their deeds end except for three: ongoing charity, beneficial knowledge, or a righteous child.",
    source: { ur: "صحیح مسلم: 1631", ar: "صحيح مسلم: 1631", en: "Sahih Muslim: 1631" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "فَضْلُ الْعَالِمِ عَلَى الْعَابِدِ كَفَضْلِ الْقَمَرِ لَيْلَةَ الْبَدْرِ عَلَى سَائِرِ الْكَوَاكِبِ.",
    ur: "عالم کی فضیلت عابد پر ایسی ہے جیسے چودھویں کے چاند کی فضیلت تمام ستاروں پر۔",
    en: "The superiority of the scholar over the worshipper is like that of the full moon over all the stars.",
    source: { ur: "سنن ابی داؤد: 3641", ar: "سنن أبي داود: 3641", en: "Sunan Abi Dawud: 3641" },
  },
  {
    kind: "quote",
    arabic_text: "أَعَزُّ مَكَانٍ فِي الدُّنَى سَرْجُ سَابِحٍ ٭ وَخَيْرُ جَلِيسٍ فِي الزَّمَانِ كِتَابُ",
    ur: "ہر زمانے میں انسان کا سب سے بہترین اور وفادار ہم نشین کتاب ہے۔",
    en: "The finest and most faithful companion in every age is a good book.",
    source: { ur: "ابو الطیب المتنبی", ar: "أبو الطيب المتنبي", en: "Al-Mutanabbi" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "إِنَّ الْمَلَائِكَةَ لَتَضَعُ أَجْنِحَتَهَا رِضًا لِطَالِبِ الْعِلْمِ.",
    ur: "فرشتے طالب علم کے عمل سے خوش ہو کر اس کے لیے اپنے پر بچھا دیتے ہیں۔",
    en: "The angels lower their wings in approval for the seeker of knowledge.",
    source: { ur: "سنن ابی داؤد: 3641", ar: "سنن أبي داود: 3641", en: "Sunan Abi Dawud: 3641" },
  },
  {
    kind: "hadith",
    grade: "حسن",
    arabic_text: "نَضَّرَ اللَّهُ امْرَأً سَمِعَ مِنَّا حَدِيثًا فَحَفِظَهُ حَتَّى يُبَلِّغَهُ.",
    ur: "اللہ تعالیٰ اس شخص کو ترو تازہ رکھے جو میری بات سنے، اسے یاد رکھے اور آگے پہنچا دے۔",
    en: "May Allah brighten the face of one who hears my words, preserves them, and conveys them.",
    source: { ur: "جامع ترمذی: 2656", ar: "جامع الترمذي: 2656", en: "Jami at-Tirmidhi: 2656" },
  },
  {
    kind: "quote",
    arabic_text: "قَيِّدُوا الْعِلْمَ بِالْكِتَابِ.",
    ur: "علم کی حفاظت اس کو لکھنے اور اس پر عمل کرنے سے ہوتی ہے۔",
    en: "Secure knowledge by writing it down and acting upon it.",
    source: { ur: "انس بن مالک رضی اللہ عنہ", ar: "أنس بن مالك رضي الله عنه", en: "Anas ibn Malik" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "الدِّينُ النَّصِيحَةُ: لِلَّهِ وَلِكِتَابِهِ وَلِرَسُولِهِ وَلِأَئِمَّةِ الْمُسْلِمِينَ وَعَامَّتِهِمْ.",
    ur: "دین خیر خواہی کا نام ہے: اللہ کے لیے، اس کی کتاب کے لیے، اس کے رسول کے لیے اور مسلمانوں کے لیے۔",
    en: "Religion is sincere goodwill: toward Allah, His Book, His Messenger, and all Muslims.",
    source: { ur: "صحیح مسلم: 55", ar: "صحيح مسلم: 55", en: "Sahih Muslim: 55" },
  },
  {
    kind: "hadith",
    grade: "حسن",
    arabic_text: "الْكَلِمَةُ الْحِكْمَةُ ضَالَّةُ الْمُؤْمِنِ، فَحَيْثُ وَجَدَهَا فَهُوَ أَحَقُّ بِهَا.",
    ur: "حکمت مومن کی گم شدہ چیز ہے، وہ جہاں ملے اس کا سب سے زیادہ حقدار ہے۔",
    en: "Wisdom is the lost property of the believer; wherever they find it, they are most entitled to it.",
    source: { ur: "جامع ترمذی: 2687", ar: "جامع الترمذي: 2687", en: "Jami at-Tirmidhi: 2687" },
  },
  {
    kind: "quote",
    arabic_text: "مَا أُوتِيَ أَحَدٌ شَيْئًا أَفْضَلَ مِنَ الْعِلْمِ وَالتَّوَاضُعِ.",
    ur: "تواضع علم کا زیور ہے اور بے ادبی محرومی کا سبب ہے۔",
    en: "Humility is the ornament of knowledge, while arrogance leads to deprivation.",
    source: { ur: "امام مالک رحمہ اللہ", ar: "الإمام مالك رحمه الله", en: "Imam Malik" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ.",
    ur: "جو اللہ اور آخرت پر ایمان رکھتا ہو، وہ اچھی بات کہے یا خاموش رہے۔",
    en: "Whoever believes in Allah and the Last Day should speak good or remain silent.",
    source: { ur: "صحیح بخاری: 6018", ar: "صحيح البخاري: 6018", en: "Sahih al-Bukhari: 6018" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "يَسِّرُوا وَلَا تُعَسِّرُوا، وَبَشِّرُوا وَلَا تُنَفِّرُوا.",
    ur: "آسانی پیدا کرو اور تنگی نہ ڈالو، خوشخبری سناؤ اور نفرت نہ دلاؤ۔",
    en: "Make things easy and do not make them difficult; give glad tidings and do not drive people away.",
    source: { ur: "صحیح بخاری: 69", ar: "صحيح البخاري: 69", en: "Sahih al-Bukhari: 69" },
  },
  {
    kind: "quote",
    arabic_text: "الْعِلْمُ بِغَيْرِ عَمَلٍ كَالشَّجَرِ بِغَيْرِ ثَمَرٍ.",
    ur: "علم بغیر عمل کے بے ثمر درخت کی مانند ہے۔",
    en: "Knowledge without action is like a tree without fruit.",
    source: { ur: "امام غزالی رحمہ اللہ", ar: "الإمام الغزالي رحمه الله", en: "Imam al-Ghazali" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "بَلِّغُوا عَنِّي وَلَوْ آيَةً.",
    ur: "میری طرف سے پہنچا دو خواہ ایک ہی آیت ہو۔",
    en: "Convey from me, even if it is only a single verse.",
    source: { ur: "صحیح بخاری: 3461", ar: "صحيح البخاري: 3461", en: "Sahih al-Bukhari: 3461" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "مَنْ لَا يَرْحَمُ لَا يُرْحَمُ.",
    ur: "جو شخص لوگوں پر رحم نہیں کرتا، اللہ اس پر رحم نہیں فرماتا۔",
    en: "He who does not show mercy will not be shown mercy.",
    source: { ur: "صحیح بخاری: 5997", ar: "صحيح البخاري: 5997", en: "Sahih al-Bukhari: 5997" },
  },
  {
    kind: "quote",
    arabic_text: "لَا يَتَعَلَّمُ الْعِلْمَ مُسْتَحْيٍ وَلَا مُسْتَكْبِرٌ.",
    ur: "دو شخص علم حاصل نہیں کر سکتے: شرمانے والا اور تکبر کرنے والا۔",
    en: "Two types never attain knowledge: the one too shy to ask and the one too arrogant to learn.",
    source: { ur: "مجاہد بن جبر رحمہ اللہ", ar: "مجاهد بن جبر رحمه الله", en: "Mujahid ibn Jabr" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "لَيْسَ الشَّدِيدُ بِالصُّرَعَةِ، إِنَّمَا الشَّدِيدُ الَّذِي يَمْلِكُ نَفْسَهُ عِنْدَ الْغَضَبِ.",
    ur: "طاقتور وہ نہیں جو پچھاڑ دے، بلکہ طاقتور وہ ہے جو غصے کے وقت اپنے آپ پر قابو رکھے۔",
    en: "The strong person is not the one who overpowers others, but one who controls themselves in anger.",
    source: { ur: "صحیح بخاری: 6114", ar: "صحيح البخاري: 6114", en: "Sahih al-Bukhari: 6114" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "مَا نَقَصَتْ صَدَقَةٌ مِنْ مَالٍ، وَمَا زَادَ اللَّهُ عَبْدًا بِعَفْوٍ إِلَّا عِزًّا.",
    ur: "صدقہ مال کو کم نہیں کرتا، اور معاف کرنے سے اللہ بندے کی عزت بڑھاتا ہے۔",
    en: "Charity does not decrease wealth, and Allah increases in honor the servant who forgives.",
    source: { ur: "صحیح مسلم: 2588", ar: "صحيح مسلم: 2588", en: "Sahih Muslim: 2588" },
  },
  {
    kind: "quote",
    arabic_text: "أَنْفَسُ الأَوْقَاتِ مَا أُنْفِقَ فِي طَلَبِ الْعِلْمِ النَّافِعِ.",
    ur: "دنیا میں سب سے قیمتی وقت وہ ہے جو نفع بخش علم کے حصول میں گزرے۔",
    en: "The most precious hours are those spent in the pursuit of beneficial knowledge.",
    source: { ur: "امام ابن قیم رحمہ اللہ", ar: "ابن القيم رحمه الله", en: "Ibn al-Qayyim" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "مَنْ دَلَّ عَلَى خَيْرٍ فَلَهُ مِثْلُ أَجْرِ فَاعِلِهِ.",
    ur: "جس نے کسی بھلائی کی رہنمائی کی تو اسے عمل کرنے والے کے برابر اجر ملتا ہے۔",
    en: "Whoever guides someone to goodness will have a reward like that of the one who does it.",
    source: { ur: "صحیح مسلم: 1893", ar: "صحيح مسلم: 1893", en: "Sahih Muslim: 1893" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "إِنَّ مِنْ خِيَارِكُمْ أَحْسَنَكُمْ أَخْلَاقًا.",
    ur: "تم میں سب سے بہتر وہ ہیں جن کے اخلاق سب سے اچھے ہیں۔",
    en: "The best among you are those who have the finest character.",
    source: { ur: "صحیح بخاری: 3559", ar: "صحيح البخاري: 3559", en: "Sahih al-Bukhari: 3559" },
  },
  {
    kind: "quote",
    arabic_text: "الْمَكْتَبَةُ بُسْتَانُ الْقُلُوبِ وَسِرَاجُ الْعُقُولِ.",
    ur: "کتب خانہ دلوں کا باغ اور عقلوں کا چراغ ہے۔",
    en: "A library is the garden of hearts and the lantern of minds.",
    source: { ur: "اقوالِ حکماء", ar: "أقوال الحكماء", en: "Classical Maxim" },
  },
  {
    kind: "hadith",
    grade: "حسن",
    arabic_text: "مِنْ حُسْنِ إِسْلَامِ الْمَرْءِ تَرْكُهُ مَا لَا يَعْنِيهِ.",
    ur: "مسلمان کے حسنِ اسلام کی علامت یہ ہے کہ وہ بے فائدہ باتوں کو چھوڑ دے۔",
    en: "Part of the perfection of one's Islam is leaving alone that which does not concern them.",
    source: { ur: "جامع ترمذی: 2317", ar: "جامع الترمذي: 2317", en: "Jami at-Tirmidhi: 2317" },
  },
  {
    kind: "hadith",
    grade: "صحیح",
    arabic_text: "إِنَّ اللَّهَ لَا يَنْظُرُ إِلَى صُوَرِكُمْ وَأَمْوَالِكُمْ، وَلَكِنْ يَنْظُرُ إِلَى قُلُوبِكُمْ وَأَعْمَالِكُمْ.",
    ur: "اللہ تعالیٰ تمہاری صورتوں اور مال کو نہیں بلکہ تمہارے دلوں اور اعمال کو دیکھتا ہے۔",
    en: "Allah does not look at your appearances or wealth, but rather He looks at your hearts and deeds.",
    source: { ur: "صحیح مسلم: 2564", ar: "صحيح مسلم: 2564", en: "Sahih Muslim: 2564" },
  },
];

export const BUNDLED_HADITHS: DailyWisdomItem[] = RAW_BUNDLED_HADITHS.map((entry) => ({
  kind: entry.kind,
  grade: entry.grade,
  arabic_text: entry.arabic_text,
  text: {
    ur: entry.ur,
    ar: entry.arabic_text,
    en: entry.en,
  },
  source: entry.source,
}));

export const DAILY_WISDOM = BUNDLED_HADITHS;

export function getKarachiDayIndex(date: Date = new Date()): number {
  try {
    const pktYmd = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Karachi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
    const [y, m, d] = pktYmd.split("-").map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  } catch {
    return Math.floor(date.getTime() / 86_400_000);
  }
}

export function getDailyWisdomIndex(date: Date = new Date()): number {
  return Math.abs(getKarachiDayIndex(date)) % BUNDLED_HADITHS.length;
}

function sanitizeAudioUrl(val: unknown): string | undefined {
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://") || trimmed.startsWith("/")) {
    return trimmed;
  }
  return undefined;
}

function normalizeEntry(raw: unknown): DailyWisdomItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;

  const nestedText =
    r.text && typeof r.text === "object" ? (r.text as Record<string, unknown>) : null;
  const nestedSource =
    r.source && typeof r.source === "object" ? (r.source as Record<string, unknown>) : null;

  const flatText = typeof r.text === "string" ? r.text.trim() : "";
  const flatArabicText = typeof r.arabic_text === "string" ? r.arabic_text.trim() : "";
  const flatSource = typeof r.source === "string" ? r.source.trim() : "";

  const urText = String(nestedText?.ur ?? r.text_ur ?? flatText).trim();
  const explicitArabic = String(
    flatArabicText || nestedText?.ar || r.text_ar || ""
  ).trim();
  const arText = explicitArabic || urText;
  const enText = String(nestedText?.en ?? r.text_en ?? urText).trim();

  if (!urText && !explicitArabic) return null;
  if (!flatSource && !nestedSource?.ur) return null;

  const urSource = String(nestedSource?.ur ?? r.source_ur ?? flatSource).trim();
  const arSource = String(nestedSource?.ar ?? r.source_ar ?? urSource).trim();
  const enSource = String(nestedSource?.en ?? r.source_en ?? urSource).trim();

  let daySlot: number | undefined;
  if (typeof r.day_slot === "number" && Number.isFinite(r.day_slot)) {
    daySlot = Math.trunc(r.day_slot);
  } else if (typeof r.day_slot === "string" && /^\d+$/.test(r.day_slot.trim())) {
    daySlot = Number.parseInt(r.day_slot.trim(), 10);
  }

  const tag = typeof r.tag === "string" && r.tag.trim() ? r.tag.trim() : undefined;
  const grade = typeof r.grade === "string" && r.grade.trim() ? r.grade.trim() : undefined;
  const arabicAudioUrl = sanitizeAudioUrl(r.arabic_audio_url);
  const urduAudioUrl = sanitizeAudioUrl(r.urdu_audio_url);
  const kind: "hadith" | "quote" =
    r.kind === "quote" || tag === "آج کا قول" ? "quote" : "hadith";

  return {
    day_slot: daySlot,
    kind,
    tag,
    grade,
    arabic_text: explicitArabic || undefined,
    arabic_audio_url: arabicAudioUrl,
    urdu_audio_url: urduAudioUrl,
    text: { ur: urText || explicitArabic, ar: arText, en: enText || urText || explicitArabic },
    source: { ur: urSource, ar: arSource || urSource, en: enSource || urSource },
  };
}

export function readCachedHadithWindow(): HadithWindowCache | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(HADITH_WINDOW_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;

    if (Array.isArray(parsed)) {
      const items = parsed.map(normalizeEntry).filter((i): i is DailyWisdomItem => i !== null);
      if (items.length === 0) return null;
      const startDay = items.find((i) => typeof i.day_slot === "number")?.day_slot ?? getKarachiDayIndex();
      return { fetchedAtDay: startDay, startDay, items };
    }

    const rec = parsed as Record<string, unknown>;
    const rawItems = Array.isArray(rec.items)
      ? rec.items
      : Array.isArray(rec.entries)
        ? rec.entries
        : Array.isArray(rec.rows)
          ? rec.rows
          : [];
    const items = rawItems.map(normalizeEntry).filter((i): i is DailyWisdomItem => i !== null);
    if (items.length === 0) return null;

    const todayDay = getKarachiDayIndex();
    const firstSlot = items.find((i) => typeof i.day_slot === "number")?.day_slot ?? todayDay;
    const fetchedAtDay =
      typeof rec.fetchedAtDay === "number" && Number.isFinite(rec.fetchedAtDay)
        ? Math.trunc(rec.fetchedAtDay)
        : firstSlot;
    const startDay =
      typeof rec.startDay === "number" && Number.isFinite(rec.startDay)
        ? Math.trunc(rec.startDay)
        : firstSlot;

    return { fetchedAtDay, startDay, items };
  } catch {
    return null;
  }
}

export function writeCachedHadithWindow(
  items: DailyWisdomItem[],
  todayDay: number = getKarachiDayIndex()
): HadithWindowCache | null {
  if (typeof window === "undefined" || items.length === 0) return null;
  const sorted = items
    .slice(0, 30)
    .sort((a, b) => (a.day_slot ?? todayDay) - (b.day_slot ?? todayDay));
  const startDay = sorted[0]?.day_slot ?? todayDay;
  const payload: HadithWindowCache = {
    fetchedAtDay: todayDay,
    startDay,
    items: sorted,
  };
  try {
    window.localStorage.setItem(HADITH_WINDOW_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private browsing errors
  }
  return payload;
}

export function shouldRefreshHadithWindow(
  cache: HadithWindowCache | null,
  todayDay: number = getKarachiDayIndex()
): boolean {
  if (!cache || cache.items.length === 0) return true;
  if (todayDay - cache.fetchedAtDay >= REFETCH_AFTER_DAYS) return true;
  if (todayDay < cache.startDay) return true;

  const hasExactToday = cache.items.some((item) => item.day_slot === todayDay);
  const lastSlot = cache.items[cache.items.length - 1]?.day_slot;
  const inWindowSpan =
    typeof lastSlot === "number"
      ? todayDay <= lastSlot
      : todayDay < cache.startDay + cache.items.length;

  return !hasExactToday && !inWindowSpan;
}

export function pickTodaysHadithEntry(
  cache: HadithWindowCache | null,
  now: Date = new Date()
): DailyWisdomItem {
  const todayDay = getKarachiDayIndex(now);
  if (cache && cache.items.length > 0) {
    const exactMatch = cache.items.find((e) => e.day_slot === todayDay);
    if (exactMatch) return exactMatch;

    const offset = todayDay - cache.startDay;
    if (offset >= 0 && offset < cache.items.length) {
      return cache.items[offset];
    }

    const upcoming = cache.items.find((e) => typeof e.day_slot === "number" && e.day_slot >= todayDay);
    if (upcoming) return upcoming;

    return cache.items[Math.abs(todayDay) % cache.items.length];
  }
  return BUNDLED_HADITHS[Math.abs(todayDay) % BUNDLED_HADITHS.length];
}

/**
 * When online and haqqania_hadith_window_v1 is missing, stale (todayDay - fetchedAtDay >= 23),
 * or out of range, fetches up to 30 approved active rows from public.daily_hadiths (never client Gemini).
 */
export async function syncApprovedHadithWindow(
  existingCache: HadithWindowCache | null
): Promise<HadithWindowCache | null> {
  if (!isSupabaseConfigured) return null;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return null;

  const todayDay = getKarachiDayIndex();
  if (!shouldRefreshHadithWindow(existingCache, todayDay)) {
    return null;
  }

  try {
    const primaryRes = await supabase
      .from("daily_hadiths")
      .select("day_slot,tag,arabic_text,text,source,grade,arabic_audio_url,urdu_audio_url")
      .eq("is_approved", true)
      .eq("is_active", true)
      .gte("day_slot", todayDay)
      .order("day_slot", { ascending: true })
      .limit(30);

    let data: unknown[] | null = primaryRes.data as unknown[] | null;
    let error: unknown = primaryRes.error;

    if (error) {
      const fallbackRes = await supabase
        .from("daily_hadiths")
        .select("day_slot,tag,arabic_text,text,source,grade")
        .eq("is_approved", true)
        .eq("is_active", true)
        .gte("day_slot", todayDay)
        .order("day_slot", { ascending: true })
        .limit(30);
      data = fallbackRes.data as unknown[] | null;
      error = fallbackRes.error;
    }

    if (error || !data || data.length === 0) return null;

    const items = data
      .map(normalizeEntry)
      .filter((item): item is DailyWisdomItem => item !== null);
    if (items.length === 0) return null;

    return writeCachedHadithWindow(items, todayDay);
  } catch {
    return null;
  }
}

export function updateCachedHadithAudioUrls(
  match: { day_slot?: number; arabic_text?: string },
  urls: { arabic_audio_url?: string; urdu_audio_url?: string }
): void {
  if (typeof window === "undefined") return;
  const arUrl = sanitizeAudioUrl(urls.arabic_audio_url);
  const urUrl = sanitizeAudioUrl(urls.urdu_audio_url);
  if (!arUrl && !urUrl) return;

  const existing = readCachedHadithWindow();
  if (!existing) return;

  let changed = false;
  const updatedItems = existing.items.map((item) => {
    const slotMatch =
      typeof match.day_slot === "number" &&
      typeof item.day_slot === "number" &&
      item.day_slot === match.day_slot;
    const textMatch = Boolean(match.arabic_text && item.arabic_text === match.arabic_text);
    if (!slotMatch && !textMatch) return item;

    changed = true;
    return {
      ...item,
      ...(arUrl ? { arabic_audio_url: arUrl } : {}),
      ...(urUrl ? { urdu_audio_url: urUrl } : {}),
    };
  });

  if (!changed) return;
  try {
    window.localStorage.setItem(
      HADITH_WINDOW_CACHE_KEY,
      JSON.stringify({
        fetchedAtDay: existing.fetchedAtDay,
        startDay: existing.startDay,
        items: updatedItems,
      })
    );
  } catch {
    // Ignore storage errors
  }
}
