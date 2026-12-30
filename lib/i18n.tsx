"use client";
import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { SUBJECT_EN, LANGUAGE_EN, VALUE_EN } from "./supabase";
import { trackEvent, updateVisitorLanguage } from "./analytics";

export type Lang = "ur" | "ar" | "en";

const SUBJECT_AR: Record<string, string> = {
  "تفسیر": "التفسير",
  "اصول تفسیر": "أصول التفسير",
  "حدیث": "الحديث",
  "شروحات حدیث": "شروح الحديث",
  "اصول حدیث": "أصول الحديث",
  "فقہ": "الفقه",
  "فتاویٰ": "الفتاوى",
  "اصول فقہ": "أصول الفقه",
  "عقائد": "العقائد",
  "سیرت": "السيرة النبوية",
  "تاریخ": "التاريخ",
  "نحو": "النحو",
  "صرف": "الصرف",
  "بلاغت": "البلاغة",
  "منطق": "المنطق",
  "ادب": "الأدب",
  "تصوف و اخلاق": "التصوف والأخلاق",
  "متفرق": "متفرقات",
};

const LANGUAGE_AR: Record<string, string> = {
  "عربی": "العربية",
  "اردو": "الأردية",
  "فارسی": "الفارسية",
  "پشتو": "البشتوية",
  "انگریزی": "الإنجليزية",
};

const VALUE_AR: Record<string, string> = {
  "مطبوعہ": "مطبوع",
  "قلمی": "مخطوط",
  "قیمتاً": "شراء",
  "وقفاً": "وقف",
};

const dict = {
  brand: { ur: "کتب خانہ دار العلوم حقانیہ", ar: "مكتبة دار العلوم حقانية", en: "Darul Uloom Haqqania Library" },
  place: { ur: "اکوڑہ خٹک", ar: "أكورة ختك", en: "Akora Khattak" },
  tagline: {
    ur: "کتب خانے کی تمام کتابیں تلاش کریں اور دیکھیں کہ کون سی کتاب اس وقت دستیاب ہے",
    ar: "ابحث في جميع كتب المكتبة وتعرّف على الكتب المتوفرة على الرفوف الآن",
    en: "Search every book in the library and see which ones are on the shelf right now",
  },
  searchPh: {
    ur: "کتاب، مصنف یا ناشر کا نام لکھیں… (اردو، عربی یا انگریزی)",
    ar: "اكتب اسم الكتاب أو المؤلف أو الناشر… (بالعربية أو الأردية أو الإنجليزية)",
    en: "Book, author or publisher… (Urdu, Arabic or English)",
  },
  adminSearchPh: {
    ur: "کتاب، مصنف، ناشر یا الماری نمبر لکھیں... (اردو، عربی یا انگریزی)",
    ar: "اكتب اسم الكتاب أو المؤلف أو الناشر أو رقم الرف... (بالعربية أو الأردية أو الإنجليزية)",
    en: "Book, author, publisher or rack no... (Urdu, Arabic or English)",
  },
  rackFilterLabel: {
    ur: "الماری کے لحاظ سے فلٹر کریں",
    ar: "تصفية حسب الرف",
    en: "Filter by rack",
  },
  allSubjects: { ur: "تمام فنون", ar: "جميع الفنون", en: "All subjects" },
  allLanguages: { ur: "تمام زبانیں", ar: "جميع اللغات", en: "All languages" },
  onlyAvailable: { ur: "صرف دستیاب کتابیں", ar: "الكتب المتوفرة فقط", en: "Available only" },
  clearFilters: { ur: "فلٹرز صاف کریں", ar: "مسح التصفية", en: "Clear filters" },
  sortTitle: { ur: "نام کے لحاظ سے", ar: "حسب العنوان", en: "By title" },
  sortNew: { ur: "نئی کتابیں پہلے", ar: "الأحدث أولاً", en: "Newest first" },
  titles: { ur: "عنوانات", ar: "العناوين", en: "Titles" },
  copies: { ur: "کل نسخے", ar: "إجمالي النسخ", en: "Total copies" },
  availableNow: { ur: "ابھی دستیاب", ar: "المتوفر الآن", en: "Available now" },
  results: { ur: "نتائج", ar: "نتيجة", en: "results" },
  noResults: {
    ur: "کوئی کتاب نہیں ملی۔ دوسرا نام یا ہجے آزمائیں۔",
    ar: "لم يتم العثور على أي كتاب. جرّب اسماً أو تهجئة أخرى.",
    en: "No books found. Try another name or spelling.",
  },
  emptyCatalog: {
    ur: "کتب خانہ اس وقت خالی ہے — کتابیں شامل کیے جانے کے بعد یہاں نظر آئیں گی۔",
    ar: "المكتبة فارغة حالياً — ستظهر الكتب هنا فور إضافتها.",
    en: "The catalog is currently empty — books will appear here once added.",
  },
  allBooksCard: { ur: "تمام کتابیں", ar: "جميع الكتب", en: "All Books" },
  dailyHadithTag: { ur: "آج کی حدیث", ar: "حديث اليوم", en: "Hadith of the Day" },
  dailyQuoteTag: { ur: "آج کا قول", ar: "حكمة اليوم", en: "Quote of the Day" },
  hadithAudioPlay: { ur: "حدیث سنیں", ar: "استماع", en: "Listen" },
  hadithAudioStop: { ur: "آواز بند کریں", ar: "إيقاف الصوت", en: "Stop audio" },
  hadithAudioLoading: { ur: "آواز تیار ہو رہی ہے…", ar: "جارٍ تحضير الصوت…", en: "Preparing audio…" },
  hadithAudioNoUrduVoice: {
    ur: "اس ڈیوائس پر اردو آواز دستیاب نہیں — صرف عربی متن چلایا گیا",
    ar: "صوت اللغة الأردية غير متوفر على هذا الجهاز",
    en: "Urdu speech voice is unavailable on this device",
  },
  hadithAudioUnavailable: {
    ur: "اس ڈیوائس پر صوتی تلاوت دستیاب نہیں",
    ar: "التلاوة الصوتية غير مدعومة على هذا الجهاز",
    en: "Audio playback is unavailable on this device",
  },
  racksCard: { ur: "الماریاں", ar: "الرفوف", en: "Racks" },
  authorsCard: { ur: "مصنفین", ar: "المؤلفون", en: "Authors" },
  racksCoverageLabel: { ur: "درج کتابیں", ar: "كتب مفهرسة", en: "shelved" },
  authorsCreditedLabel: { ur: "مندرج کتابیں", ar: "كتب منسوبة", en: "credited" },
  noRacksFound: {
    ur: "ابھی کوئی الماری درج نہیں ہے۔",
    ar: "لم يتم تسجيل أي رف بعد.",
    en: "No racks listed yet.",
  },
  noAuthorsFound: {
    ur: "ابھی کوئی مصنف درج نہیں ہے۔",
    ar: "لم يتم تسجيل أي مؤلف بعد.",
    en: "No authors listed yet.",
  },
  filterPanelSearchPh: {
    ur: "فہرست میں تلاش کریں...",
    ar: "ابحث في القائمة...",
    en: "Filter list...",
  },
  available: { ur: "دستیاب", ar: "متوفر", en: "Available" },
  unavailable: { ur: "دستیاب نہیں", ar: "غير متوفر", en: "Not available" },
  of: { ur: "میں سے", ar: "من", en: "of" },
  author: { ur: "مصنف", ar: "المؤلف", en: "Author" },
  publisher: { ur: "ناشر", ar: "الناشر", en: "Publisher" },
  subject: { ur: "فن", ar: "الفن / الموضوع", en: "Subject" },
  language: { ur: "زبان", ar: "اللغة", en: "Language" },
  volumes: { ur: "جلدیں", ar: "المجلدات", en: "Volumes" },
  shelf: { ur: "الماری / خانہ", ar: "الرف / الخزانة", en: "Shelf" },
  shelfNotice: {
    ur: "یہ کتاب الماری {shelf} میں ملے گی",
    ar: "يوجد هذا الكتاب على الرف {shelf}",
    en: "Find it on shelf {shelf}",
  },
  year: { ur: "سن اشاعت", ar: "سنة النشر", en: "Year" },
  edition: { ur: "طبع", ar: "الطبعة", en: "Edition" },
  notes: { ur: "نوٹ", ar: "ملاحظات", en: "Notes" },
  back: { ur: "واپس فہرست پر", ar: "العودة إلى فهرس الكتب", en: "Back to catalogue" },
  homeNav: { ur: "سرورق", ar: "الرئيسية", en: "Home" },
  catalogueNav: { ur: "فہرست کتب", ar: "فهرس الكتب", en: "Catalogue" },
  changeLang: { ur: "زبان تبدیل کریں", ar: "تغيير اللغة", en: "Change language" },
  pdfSoon: { ur: "اس کتاب کا PDF نسخہ ابھی موجود نہیں", ar: "لا تتوفر نسخة PDF لهذا الكتاب حالياً", en: "No PDF copy yet" },
  readPdf: { ur: "PDF پڑھیں", ar: "قراءة PDF", en: "Read PDF" },
  loading: { ur: "لوڈ ہو رہا ہے…", ar: "جارٍ التحميل…", en: "Loading…" },
  admin: { ur: "انتظامیہ", ar: "لوحة الإدارة", en: "Admin" },
  login: { ur: "داخل ہوں", ar: "تسجيل الدخول", en: "Sign in" },
  logout: { ur: "باہر نکلیں", ar: "تسجيل الخروج", en: "Sign out" },
  email: { ur: "ای میل", ar: "البريد الإلكتروني", en: "Email" },
  password: { ur: "پاس ورڈ", ar: "كلمة المرور", en: "Password" },
  showPassword: { ur: "پاس ورڈ دکھائیں", ar: "إظهار كلمة المرور", en: "Show password" },
  hidePassword: { ur: "پاس ورڈ چھپائیں", ar: "إخفاء كلمة المرور", en: "Hide password" },
  loginFail: { ur: "ای میل یا پاس ورڈ درست نہیں", ar: "البريد الإلكتروني أو كلمة المرور غير صحيحة", en: "Wrong email or password" },
  notAdmin: { ur: "اس اکاؤنٹ کو ترمیم کی اجازت نہیں", ar: "لا يملك هذا الحساب صلاحية التعديل", en: "This account is not allowed to edit" },
  addBook: { ur: "نئی کتاب شامل کریں", ar: "إضافة كتاب جديد", en: "Add a book" },
  importCsv: { ur: "ایکسل / CSV سے درآمد", ar: "استيراد من Excel / CSV", en: "Import from Excel / CSV" },
  edit: { ur: "ترمیم", ar: "تعديل", en: "Edit" },
  del: { ur: "حذف", ar: "حذف", en: "Delete" },
  confirmDel: { ur: "کیا آپ واقعی یہ کتاب حذف کرنا چاہتے ہیں؟", ar: "هل تريد حذف هذا الكتاب نهائياً؟", en: "Delete this book permanently?" },
  issue: { ur: "جاری کریں", ar: "إعارة", en: "Issue" },
  ret: { ur: "واپسی", ar: "إرجاع", en: "Return" },
  save: { ur: "محفوظ کریں", ar: "حفظ", en: "Save" },
  saving: { ur: "محفوظ ہو رہا ہے…", ar: "جارٍ الحفظ…", en: "Saving…" },
  saved: { ur: "محفوظ ہو گیا", ar: "تم الحفظ", en: "Saved" },
  cancel: { ur: "منسوخ", ar: "إلغاء", en: "Cancel" },
  title: { ur: "کتاب کا نام", ar: "عنوان الكتاب", en: "Title" },
  titleRoman: { ur: "نام (انگریزی حروف میں)", ar: "العنوان (بالحروف اللاتينية)", en: "Title in English letters" },
  authorRoman: { ur: "مصنف (انگریزی حروف میں)", ar: "المؤلف (بالحروف اللاتينية)", en: "Author in English letters" },
  copiesTotal: { ur: "کل نسخے", ar: "إجمالي النسخ", en: "Total copies" },
  copiesAvail: { ur: "دستیاب نسخے", ar: "النسخ المتوفرة", en: "Copies available" },
  cover: { ur: "سرورق کی تصویر", ar: "صورة الغلاف", en: "Cover photo" },
  coverHelp: { ur: "فون سے تصویر کھینچیں یا فائل منتخب کریں", ar: "التقط صورة بهاتفك أو اختر ملفاً", en: "Take a photo with your phone or pick a file" },
  removeCover: { ur: "تصویر ہٹائیں", ar: "إزالة الصورة", en: "Remove photo" },
  pdfUrl: { ur: "PDF لنک (اختیاری)", ar: "رابط PDF (اختياري)", en: "PDF link (optional)" },
  newBook: { ur: "نئی کتاب", ar: "كتاب جديد", en: "New book" },
  editBook: { ur: "کتاب میں ترمیم", ar: "تعديل الكتاب", en: "Edit book" },
  required: { ur: "کتاب کا نام ضروری ہے", ar: "عنوان الكتاب مطلوب", en: "Title is required" },
  copiesErr: {
    ur: "دستیاب نسخے کل نسخوں سے زیادہ نہیں ہو سکتے",
    ar: "لا يمكن أن تتجاوز النسخ المتوفرة إجمالي النسخ",
    en: "Available copies cannot exceed total copies",
  },
  importTitle: { ur: "ایک ساتھ بہت سی کتابیں شامل کریں", ar: "إضافة عدة كتب دفعة واحدة", en: "Add many books at once" },
  importHelp: {
    ur: "نمونہ فائل ڈاؤن لوڈ کریں، ایکسل میں بھریں، پھر \"CSV UTF-8\" کے طور پر محفوظ کر کے یہاں اپ لوڈ کریں۔",
    ar: "حمّل ملف القالب، واملأه في برنامج Excel، ثم احفظه بصيغة \"CSV UTF-8\" وارفعه هنا.",
    en: "Download the template, fill it in Excel, save as \"CSV UTF-8\", then upload it here.",
  },
  template: { ur: "نمونہ فائل ڈاؤن لوڈ کریں", ar: "تحميل ملف القالب", en: "Download template" },
  chooseFile: { ur: "CSV فائل منتخب کریں", ar: "اختيار ملف CSV", en: "Choose CSV file" },
  rowsReady: { ur: "قطاریں درآمد کے لیے تیار", ar: "صفاً جاهزاً للاستيراد", en: "rows ready to import" },
  rowsBad: {
    ur: "قطاروں میں نام موجود نہیں، چھوڑ دی جائیں گی",
    ar: "صفاً بلا عنوان وسيتم تجاوزها",
    en: "rows have no title and will be skipped",
  },
  importNow: { ur: "درآمد کریں", ar: "استيراد الآن", en: "Import" },
  imported: { ur: "کتابیں شامل ہو گئیں", ar: "كتاباً تم استيراده", en: "books imported" },
  manage: { ur: "کتابوں کا انتظام", ar: "إدارة الكتب", en: "Manage books" },
  viewSite: { ur: "عوامی صفحہ دیکھیں", ar: "عرض الموقع العام", en: "View public site" },
  loadMore: { ur: "مزید کتابیں دکھائیں", ar: "عرض المزيد من الكتب", en: "Show more books" },
  history: { ur: "تبدیلیوں کا ریکارڈ", ar: "سجل التعديلات", en: "Change history" },
  restore: { ur: "واپس لائیں", ar: "استعادة", en: "Restore" },
  restored: { ur: "کتاب واپس آ گئی", ar: "تمت استعادة الكتاب", en: "Book restored" },
  actInsert: { ur: "نئی کتاب شامل کی", ar: "تمت الإضافة", en: "Added" },
  actUpdate: { ur: "ترمیم کی", ar: "تم التعديل", en: "Edited" },
  actDelete: { ur: "حذف کی", ar: "تم الحذف", en: "Deleted" },
  actRestore: { ur: "واپس لائی", ar: "تمت الاستعادة", en: "Restored" },
  changed: { ur: "تبدیلی", ar: "تعديل", en: "Change" },
  by: { ur: "از", ar: "بواسطة", en: "by" },
  noHistory: { ur: "ابھی کوئی تبدیلی نہیں ہوئی", ar: "لا توجد تعديلات بعد", en: "No changes yet" },
  badLink: { ur: "لنک https:// سے شروع ہونا چاہیے", ar: "يجب أن يبدأ الرابط بـ https://", en: "Link must start with https://" },
  delUndo: {
    ur: "حذف شدہ کتاب \"تبدیلیوں کا ریکارڈ\" سے واپس لائی جا سکتی ہے۔",
    ar: "يمكن استعادة الكتاب المحذوف من «سجل التعديلات».",
    en: "A deleted book can be restored from Change history.",
  },
  library: { ur: "کتب خانہ", ar: "المكتبة المركزية", en: "Library" },
  shortBrand: { ur: "دار العلوم حقانیہ", ar: "دار العلوم حقانية", en: "Darul Uloom Haqqania" },
  serialNo: { ur: "نمبر شمار", ar: "الرقم التسلسلي", en: "Serial no." },
  seriesNo: { ur: "سلسلہ وار", ar: "رقم السلسلة", en: "Series no." },
  subjectNo: { ur: "علم وار", ar: "رقم الفن", en: "Subject no." },
  printType: { ur: "مطبوعہ / قلمی", ar: "مطبوع / مخطوط", en: "Printed / manuscript" },
  printTypePh: { ur: "مثلاً: مطبوعہ، قلمی", ar: "مثال: مطبوع، مخطوط", en: "e.g. Printed, Manuscript" },
  acquisition: { ur: "قیمتاً / وقفاً", ar: "شراء / وقف", en: "Purchased / waqf" },
  dateAdded: { ur: "تاریخ داخلہ", ar: "تاريخ الإدخال", en: "Date added" },
  register: { ur: "رجسٹر کی معلومات", ar: "بيانات السجل", en: "Register details" },
  bookDetails: { ur: "کتاب کی معلومات", ar: "تفاصيل الكتاب", en: "Book details" },
  serialTaken: {
    ur: "یہ نمبر شمار پہلے سے کسی اور کتاب کو دیا جا چکا ہے",
    ar: "هذا الرقم التسلسلي مستخدم بالفعل لكتاب آخر",
    en: "This serial number is already used by another book",
  },
  notSet: { ur: "— منتخب کریں —", ar: "— اختر —", en: "— choose —" },
  backup: { ur: "بیک اپ ڈاؤن لوڈ کریں", ar: "تحميل نسخة احتياطية", en: "Download backup" },
  backupHelp: {
    ur: "تمام کتابوں کی ایکسل فائل اور مکمل نقل آپ کے کمپیوٹر میں محفوظ ہو جائے گی۔ ہفتے میں ایک بار ضرور کریں۔",
    ar: "يحفظ ملف Excel لجميع الكتب ونسخة كاملة على هذا الجهاز. يُنصح بذلك مرة واحدة أسبوعياً على الأقل.",
    en: "Saves an Excel file of all books and a complete copy to this computer. Do it at least once a week.",
  },
  footer: { ur: "آن لائن کتب خانہ", ar: "فهرس المكتبة الإلكتروني", en: "Online library catalogue" },
  aboutNav: { ur: "تعارف", ar: "نبذة عنا", en: "About" },
  navMenu: { ur: "مینو", ar: "القائمة", en: "Menu" },
  aboutKicker: {
    ur: "اکوڑہ خٹک، خیبر پختونخوا · تاسیس 1947",
    ar: "أكورة ختك، خيبر بختونخوا · تأسست عام 1947م",
    en: "Akora Khattak, Khyber Pakhtunkhwa · Est. 1947",
  },
  aboutTitle: {
    ur: "مرکزی کتب خانہ، دار العلوم حقانیہ",
    ar: "المكتبة المركزية — دار العلوم حقانية",
    en: "Central Library, Darul Uloom Haqqania",
  },
  aboutLead: {
    ur: "دار العلوم حقانیہ کی بنیاد 1947ء میں مولانا عبد الحق رحمہ اللہ نے جی ٹی روڈ، اکوڑہ خٹک (ضلع نوشہرہ، خیبر پختونخوا) میں رکھی۔ اس کا مرکزی کتب خانہ دینی و علمی ورثے کے تحفظ، کلاسیکی و عصری اسلامی علوم کی ترویج، اور طلبہ، اساتذہ اور محققین کے لیے کتابوں کی فہرست کو ڈیجیٹل صورت میں عام کرنے کے لیے کوشاں ہے۔",
    ar: "تأسست دار العلوم حقانية عام 1947م على يد فضيلة الشيخ عبد الحق رحمه الله على طريق جي تي في أكورة ختك (مديرية نوشهرة، إقليم خيبر بختونخوا). وتضطلع مكتبتها المركزية برسالة حفظ التراث الإسلامي الأصيل، ونشر العلوم الشرعية الكلاسيكية والمعاصرة، وإتاحة فهرس الكتب رقمياً للطلاب والأساتذة والباحثين.",
    en: "Founded in 1947 by Maulana Abdul Haq along GT Road in Akora Khattak, District Nowshera, Khyber Pakhtunkhwa, Darul Uloom Haqqania stands as a historic seat of Islamic learning. Its Central Library is dedicated to preserving classical and contemporary Islamic scholarship and making the library catalogue openly searchable online.",
  },
  aboutHighlightsTitle: { ur: "ذخیرۂ کتب کی جھلکیاں", ar: "أبرز مقتنيات المكتبة", en: "Collection Highlights" },
  aboutStat1Value: { ur: "25,000+", ar: "25,000+", en: "25,000+" },
  aboutStat1Label: { ur: "مطبوعہ اور نایاب جلدیں", ar: "مجلد مطبوع ونادر", en: "Printed & Rare Volumes" },
  aboutStat1Desc: {
    ur: "قدیم و جدید مطبوعات اور مستند علمی مجموعے",
    ar: "طبعات قديمة وحديثة ومجموعات علمية موثقة",
    en: "Classical editions and contemporary scholarly works",
  },
  aboutStat2Value: { ur: "قلمی نسخے", ar: "المخطوطات النادرة", en: "Rare Manuscripts" },
  aboutStat2Label: { ur: "نادر مخطوطات", ar: "ذخائر خطية أصلية", en: "Archival Handwritten Works" },
  aboutStat2Desc: {
    ur: "تاریخی قلمی نسخوں کا محفوظ علمی ذخیرہ",
    ar: "مجموعة مصونة من المخطوطات والرسائل التراثية النادرة",
    en: "Preserved handwritten treatises and historical folios",
  },
  aboutStat3Value: { ur: "علومِ اسلامیہ", ar: "العلوم الإسلامية", en: "Core Disciplines" },
  aboutStat3Label: { ur: "بنیادی دینی و علمی فنون", ar: "الفنون الشرعية الأساسية", en: "Classical Islamic Sciences" },
  aboutStat3Desc: {
    ur: "تفسیر، حدیث، فقہ، سیرت اور ادب کی جامع کتب",
    ar: "مقتنيات شاملة في التفسير والحديث والفقه والسيرة والأدب",
    en: "Comprehensive holdings across foundational fields",
  },
  aboutStat4Value: { ur: "اردو، عربی و انگریزی", ar: "بحث رقمي متعدد اللغات", en: "Multilingual Search" },
  aboutStat4Label: { ur: "ڈیجیٹل آن لائن تلاش", ar: "العربية والأردية والإنجليزية", en: "Digital Catalogue Search" },
  aboutStat4Desc: {
    ur: "کتابوں اور الماریوں کی فوری آن لائن تلاش",
    ar: "بحث فوري في الفهرس بالعنوان أو المؤلف أو رقم الرف",
    en: "Instant catalogue lookup by title, author, or shelf",
  },
  aboutDisciplinesTitle: { ur: "اہم فنون اور علمی شعبہ جات", ar: "أهم الفنون والأقسام العلمية", en: "Key Disciplines & Archives" },
  aboutDisciplinesSub: {
    ur: "مرکزی کتب خانے میں درسِ نظامی اور اعلیٰ تحقیقی مطالعات کے بنیادی اسلامی علوم کی مستند کتب منظم انداز میں محفوظ ہیں۔",
    ar: "تحتضن المكتبة المركزية مجموعات مصنّفة ومنظمة في أمهات العلوم الإسلامية والدراسات البحثية المتخصصة.",
    en: "The Central Library maintains curated collections across the foundational disciplines of Islamic scholarship and research.",
  },
  aboutDisc1Title: { ur: "تفسیر و علومِ قرآن", ar: "التفسير وعلوم القرآن", en: "Tafsir & Quranic Sciences" },
  aboutDisc1Desc: {
    ur: "کلاسیکی و معاصر تفاسیر، اصولِ تفسیر، قراءات اور قرآنی لغات کے مستند مجموعے۔",
    ar: "أمهات التفاسير القديمة والمعاصرة، وأصول التفسير، والقراءات، ومعاجم ألفاظ القرآن الكريم.",
    en: "Classical and modern Quranic exegesis, principles of Tafsir, Qira'at, and Quranic lexicons.",
  },
  aboutDisc2Title: { ur: "حدیث و اصولِ حدیث", ar: "الحديث وأصوله", en: "Hadith & Usul al-Hadith" },
  aboutDisc2Desc: {
    ur: "صحاحِ ستہ، مسانید، شروحاتِ حدیث، اسماء الرجال اور اصولِ حدیث کی جامع کتب۔",
    ar: "الكتب الستة والمسانيد وشروح الحديث وكتب الرجال ومصطلح الحديث وأصوله.",
    en: "Major Hadith compendia, authoritative commentaries, biographical evaluation, and Hadith methodology.",
  },
  aboutDisc3Title: { ur: "فقہِ حنفی و اصولِ فقہ", ar: "الفقه الحنفي وأصول الفقه", en: "Hanafi Fiqh & Usul al-Fiqh" },
  aboutDisc3Desc: {
    ur: "متون و شروحِ فقہِ حنفی، فتاویٰ کے مجموعے اور اصولِ فقہ کی بنیادی و تحقیقی تصانیف۔",
    ar: "متون وشروح الفقه الحنفي، ومجموعات الفتاوى المعتمدة، ومؤلفات أصول الفقه والقواعد الفقهية.",
    en: "Foundational Hanafi legal texts, commentaries, fatwa collections, and Islamic legal theory.",
  },
  aboutDisc4Title: { ur: "سیرت و تاریخِ اسلام", ar: "السيرة النبوية والتاريخ الإسلامي", en: "Seerah & Islamic History" },
  aboutDisc4Desc: {
    ur: "سیرتِ نبوی ﷺ، تاریخِ اسلام، طبقات، تذکرے اور برصغیر کی علمی تاریخ۔",
    ar: "كتب السيرة النبوية الشريفة، والتاريخ الإسلامي، والطبقات، والتراجم، والتاريخ العلمي لشبه القارة.",
    en: "Prophetic biography, Islamic historiography, scholarly biographies, and regional heritage.",
  },
  aboutDisc5Title: { ur: "عربی ادب، نحو اور صرف", ar: "الأدب العربي والنحو والصرف", en: "Arabic Literature & Grammar" },
  aboutDisc5Desc: {
    ur: "قواعدِ نحو و صرف، بلاغت، لغت و معاجم اور کلاسیکی عربی ادب کی منتخب کتب۔",
    ar: "مصنفات النحو والصرف والبلاغة والمعاجم اللغوية وعيون الأدب العربي الكلاسيكي.",
    en: "Classical grammar, morphology, rhetoric, lexicons, and canonical works of Arabic literature.",
  },
  aboutTimingsTitle: { ur: "کتب خانے کے اوقاتِ کار", ar: "أوقات عمل المكتبة", en: "Library Opening Hours" },
  aboutOpenDaysLabel: { ur: "کھلے دن", ar: "أيام العمل", en: "Open Days" },
  aboutOpenDaysVal: { ur: "ہفتہ تا جمعرات (ہفتے میں 6 دن)", ar: "من السبت إلى الخميس (6 أيام في الأسبوع)", en: "Saturday to Thursday (6 days a week)" },
  aboutMorningLabel: { ur: "صبح کا وقت", ar: "الفترة الصباحية", en: "Morning Session" },
  aboutMorningVal: { ur: "صبح 9:30 تا دوپہر 12:00 بجے", ar: "9:30 صباحاً – 12:00 ظهراً", en: "9:30 AM – 12:00 PM" },
  aboutAfternoonLabel: { ur: "دوپہر کا وقت", ar: "فترة الظهيرة", en: "Afternoon Session" },
  aboutAfternoonVal: { ur: "دوپہر 2:00 تا شام 5:00 بجے", ar: "2:00 ظهراً – 5:00 عصراً", en: "2:00 PM – 5:00 PM" },
  aboutEveningLabel: { ur: "شام کا وقت", ar: "الفترة المسائية", en: "Evening Session" },
  aboutEveningVal: { ur: "شام 5:00 تا رات 8:00 بجے", ar: "5:00 عصراً – 8:00 مساءً", en: "5:00 PM – 8:00 PM" },
  aboutHolidayLabel: { ur: "ہفتہ وار تعطیل", ar: "العطلة الأسبوعية", en: "Weekly Holiday" },
  aboutHolidayVal: { ur: "جمعہ کو کتب خانہ بند رہتا ہے", ar: "المكتبة مغلقة يوم الجمعة", en: "Closed on Fridays" },
  aboutAccessNote: {
    ur: "جامعہ کے زیرِ تعلیم طلبہ، اساتذہ اور باہر سے آنے والے محققین کتب خانے میں بیٹھ کر کتابوں سے استفادہ کر سکتے ہیں، جبکہ نایاب قلمی نسخے صرف کتب خانے کے اندر مطالعے (حوالہ) کے لیے مخصوص ہیں۔",
    ar: "يُتاح لطلاب الجامعة وأساتذتها والباحثين الزائرين الاطلاع على الكتب داخل قاعة المطالعة، بينما تُخصَّص المخطوطات النادرة للمطالعة المرجعية داخل المكتبة فقط.",
    en: "Enrolled students, faculty, and visiting researchers may consult books on-site in the reading hall, while rare manuscripts are strictly reference-only.",
  },
  aboutContactTitle: { ur: "مقام اور رابطہ", ar: "الموقع والتواصل", en: "Location & Contact" },
  aboutAddressLabel: { ur: "پتہ", ar: "العنوان", en: "Address" },
  aboutAddressVal: {
    ur: "مرکزی کتب خانہ، دار العلوم حقانیہ، جی ٹی روڈ، اکوڑہ خٹک، ضلع نوشہرہ، خیبر پختونخوا، پاکستان",
    ar: "المكتبة المركزية، دار العلوم حقانية، طريق جي تي، أكورة ختك، مديرية نوشهرة، خيبر بختونخوا، باكستان",
    en: "Central Library, Darul Uloom Haqqania, GT Road, Akora Khattak, District Nowshera, Khyber Pakhtunkhwa, Pakistan.",
  },
  aboutEmailLabel: { ur: "ای میل", ar: "البريد الإلكتروني", en: "Email" },
  aboutBrowseCta: { ur: "کتب خانے کی فہرست تلاش کریں", ar: "تصفّح فهرس الكتب", en: "Explore the Book Catalogue" },
  aboutAlHaqKicker: {
    ur: "علمی و فکری ترجمان · تاسیس 1965ء",
    ar: "مجلة الجامعة العلمية · تأسست عام 1965م",
    en: "Official Monthly Journal · Est. 1965",
  },
  aboutAlHaqTitle: {
    ur: "ماہنامہ الحق",
    ar: "مجلة الحق الشهرية",
    en: "Monthly Al-Haq",
  },
  aboutAlHaqDesc: {
    ur: "ماہنامہ الحق جامعہ دار العلوم حقانیہ کا باوقار ماہانہ علمی، دینی اور تحقیقی مجلہ ہے جو 1965ء سے شائع ہو رہا ہے۔ اس کے آن لائن آرکائیو میں گزشتہ شمارے، PDF فائلیں، علمی مضامین اور مستند فتاویٰ دست یاب ہیں۔",
    ar: "مجلة الحق هي المجلة الشهرية العلمية والفكرية لجامعة دار العلوم حقانية، وتصدر منذ عام 1965م. يضم أرشيفها الإلكتروني الأعداد السابقة، وملفات PDF، والمقالات البحثية، والفتاوى الشرعية.",
    en: "Monthly Al-Haq is the official scholarly journal of Jamia Darul Uloom Haqqania, published since 1965. Its digital archive provides access to past issues, downloadable PDFs, research articles, and fatawa.",
  },
  aboutAlHaqTagIssues: { ur: "قدیم شمارے", ar: "الأعداد المؤرشفة", en: "Archived Issues" },
  aboutAlHaqTagPdf: { ur: "PDF نسخے", ar: "ملفات PDF", en: "PDFs" },
  aboutAlHaqTagArticles: { ur: "علمی مضامین", ar: "مقالات علمية", en: "Articles" },
  aboutAlHaqTagFatawa: { ur: "فتاویٰ", ar: "الفتاوى", en: "Fatawa" },
  aboutAlHaqCta: {
    ur: "ماہنامہ الحق کی ویب سائٹ دیکھیں",
    ar: "زيارة موقع مجلة الحق",
    en: "Visit Monthly Al-Haq",
  },
  customSubjectOption: { ur: "دیگر / نیا فن لکھیں", ar: "أخرى / إدخال فن مخصص", en: "Other / Custom Subject" },
  customSubjectPh: {
    ur: "نیا فن لکھیں (مثلاً: اصولِ تفسیر، سیرت، ادبِ عربی)",
    ar: "اكتب اسم الفن (مثال: أصول التفسير، السيرة، الأدب العربي)",
    en: "Enter custom subject (e.g. Usul al-Tafsir, Seerah)",
  },
  customSubjectInputLabel: { ur: "نیا فن لکھیں", ar: "اسم الفن المخصص", en: "Custom subject" },
  qrCode: { ur: "کیو آر کوڈ", ar: "رمز QR", en: "QR Code" },
  qrBtn: { ur: "QR", ar: "QR", en: "QR" },
  showBookQr: { ur: "کیو آر کوڈ دکھائیں", ar: "إظهار رمز QR", en: "Show Book QR Code" },
  hideBookQr: { ur: "کیو آر کوڈ چھپائیں", ar: "إخفاء رمز QR", en: "Hide QR Code" },
  qrScanHelp: {
    ur: "فون کے کیمرے سے اسکین کر کے کتاب کی مکمل تفصیلات براہِ راست اور آف لائن دیکھیں",
    ar: "امسح الرمز بكاميرا الهاتف لعرض تفاصيل الكتاب مباشرة على الشاشة دون إنترنت",
    en: "Scan with your phone camera to view book details directly on screen — works offline",
  },
  downloadQr: { ur: "کیو آر ڈاؤن لوڈ کریں", ar: "تحميل رمز QR", en: "Download QR" },
  copyBookDetails: { ur: "تفصیلات کاپی کریں", ar: "نسخ التفاصيل", en: "Copy Details" },
  detailsCopied: { ur: "تفصیلات کاپی ہو گئیں", ar: "تم نسخ التفاصيل", en: "Details copied" },
  copyDirectLink: { ur: "براہ راست لنک", ar: "الرابط المباشر", en: "Direct Link" },
  linkCopied: { ur: "لنک کاپی ہو گیا", ar: "تم نسخ الرابط", en: "Link copied" },
  close: { ur: "بند کریں", ar: "إغلاق", en: "Close" },
  printAllQr: { ur: "تمام کیو آر پرنٹ کریں", ar: "طباعة جميع رموز QR", en: "Print All QR Labels" },
  qrPrintTitle: { ur: "کیو آر لیبل پرنٹ شیٹ", ar: "ورقة طباعة ملصقات QR", en: "Printable QR Label Sheet" },
  qrPrintHelp: {
    ur: "الماری یا فن کے لحاظ سے کتابیں منتخب کریں اور کتاب کے اندرونی سرورق پر چسپاں کرنے کے لیے اسٹیکرز پرنٹ کریں۔",
    ar: "صفِّ الكتب حسب الرف أو الفن واطبع الملصقات لإلصاقها داخل غلاف الكتاب الورقي.",
    en: "Filter books by shelf or subject and print stickers ready to paste inside the physical book cover.",
  },
  allShelves: { ur: "تمام الماریاں", ar: "جميع الرفوف", en: "All shelves" },
  printNow: { ur: "لیبلز پرنٹ کریں", ar: "طباعة الملصقات", en: "Print Labels" },
  labelsCount: { ur: "لیبلز", ar: "ملصق", en: "labels" },
  appQrTitle: { ur: "ایپ کیو آر کوڈ", ar: "رمز QR للمكتبة الرقمية", en: "Library App QR Code" },
  appQrBtn: { ur: "ایپ کیو آر", ar: "رمز التطبيق", en: "App QR" },
  appQrDigitalLibrary: {
    ur: "دار العلوم حقانیہ ڈیجیٹل لائبریری",
    ar: "المكتبة الرقمية — دار العلوم حقانية",
    en: "Darul Uloom Haqqania Digital Library",
  },
  appQrScanCta: {
    ur: "کتب خانہ آن لائن دیکھنے کے لیے اسکین کریں",
    ar: "امسح الرمز لتصفح المكتبة الرقمية",
    en: "Scan to Browse the Digital Library",
  },
  appQrMobileTitle: {
    ur: "موبائل پر کھولنے کے لیے اسکین کریں",
    ar: "امسح الرمز لفتح المكتبة على هاتفك",
    en: "Scan to Open on Mobile",
  },
  appQrMobileDesc: {
    ur: "فون کے کیمرے سے یہ کیو آر کوڈ اسکین کریں اور کتب خانے کی آن لائن فہرست براہِ راست اپنے موبائل پر کھولیں۔",
    ar: "وجّه كاميرا هاتفك نحو رمز QR لفتح فهرس المكتبة الرقمية والبحث في الكتب مباشرة من جهازك.",
    en: "Point your phone camera at this QR code to open the library catalogue directly on your mobile device.",
  },
  appQrPrintPoster: { ur: "پرنٹ کریں", ar: "طباعة الملصق", en: "Print Standee / Poster" },
  appQrPosterHint: {
    ur: "داخلی دروازوں، نوٹس بورڈز اور مطالعہ کی میزوں (A4 / A5) کے لیے پرنٹ یا ڈاؤن لوڈ کریں۔",
    ar: "جاهز للطباعة أو التحميل لمداخل المكتبة ولوحات الإعلانات وطاولات المطالعة (A4 / A5).",
    en: "Ready to download or print for A4 / A5 entrance posters, notice boards, and desk standees.",
  },
  appQrCustomUrlLabel: {
    ur: "ایپ کا ویب پتہ (اختیاری تبدیلی)",
    ar: "رابط التطبيق (تعديل اختياري)",
    en: "App Target URL (Optional Override)",
  },
  appQrResetUrl: { ur: "اصل لنک بحال کریں", ar: "استعادة الرابط الافتراضي", en: "Reset to default" },
  appQrUrlSaved: { ur: "ویب پتہ محفوظ ہو گیا", ar: "تم حفظ الرابط", en: "URL saved" },
  appQrUrlInvalid: {
    ur: "براہ کرم https:// یا http:// سے شروع ہونے والا درست لنک درج کریں",
    ar: "يرجى إدخال رابط صحيح يبدأ بـ https:// أو http://",
    en: "Please enter a valid URL starting with https:// or http://",
  },
  installApp: { ur: "موبائل ایپ انسٹال کریں", ar: "تثبيت تطبيق المكتبة", en: "Install Mobile App" },
  installAppShort: { ur: "ایپ انسٹال کریں", ar: "تثبيت التطبيق", en: "Install App" },
  installGuideTitle: {
    ur: "لائبریری ایپ انسٹال کریں",
    ar: "تثبيت تطبيق المكتبة",
    en: "Install Haqqania Library App",
  },
  installChromeTitle: {
    ur: "کروم / ایج (اینڈرائیڈ یا کمپیوٹر)",
    ar: "Chrome / Edge (أندرويد أو الحاسوب)",
    en: "Chrome / Edge (Android & Desktop)",
  },
  installChromeStep1: {
    ur: "براؤزر کے مینو (⋮ یا ⋯) یا ایڈریس بار میں موجود انسٹال آئیکن پر ٹیپ/کلک کریں۔",
    ar: "اضغط على قائمة المتصفح (⋮ أو ⋯) أو أيقونة التثبيت في شريط العنوان.",
    en: "Open the browser menu (⋮ or ⋯) or click the install icon in the address bar.",
  },
  installChromeStep2: {
    ur: "«Install app» یا «Add to Home screen» (ہوم اسکرین پر شامل کریں) منتخب کریں۔",
    ar: "اختر «تثبيت التطبيق» (Install app) أو «إضافة إلى الشاشة الرئيسية» (Add to Home screen).",
    en: "Select “Install app” or “Add to Home screen”.",
  },
  installChromeStep3: {
    ur: "تصدیق کے لیے «Install» یا «Add» دبائیں۔",
    ar: "اضغط على «تثبيت» (Install) أو «إضافة» (Add) للتأكيد.",
    en: "Tap “Install” or “Add” to confirm.",
  },
  installIosTitle: {
    ur: "سفاری (آئی فون / آئی پیڈ)",
    ar: "Safari (iPhone / iPad)",
    en: "Safari (iPhone / iPad)",
  },
  installIosHint: {
    ur: "سفاری میں Share دبائیں ← Add to Home Screen ← Add",
    ar: "اضغط مشاركة (Share) ← إضافة إلى الشاشة الرئيسية ← إضافة",
    en: "Tap Share → Add to Home Screen → Add",
  },
  installIosStep1: {
    ur: "سفاری براؤزر میں نیچے Share (شیئر) آئیکن پر ٹیپ کریں۔",
    ar: "اضغط على أيقونة المشاركة (Share) أسفل متصفح Safari.",
    en: "Tap the Share icon at the bottom of Safari.",
  },
  installIosStep2: {
    ur: "نیچے اسکرول کر کے «Add to Home Screen» (ہوم اسکرین پر شامل کریں) منتخب کریں۔",
    ar: "مرّر لأسفل واختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).",
    en: "Select Add to Home Screen.",
  },
  installIosStep3: {
    ur: "اوپر کونے میں «Add» (شامل کریں) پر ٹیپ کریں۔",
    ar: "اضغط على «إضافة» (Add) لتثبيت التطبيق على الشاشة الرئيسية.",
    en: "Tap Add to place Haqqania Library on your home screen.",
  },
  appInstalledToast: {
    ur: "دار العلوم حقانیہ لائبریری ایپ انسٹال ہو گئی!",
    ar: "تم تثبيت تطبيق مكتبة دار العلوم حقانية بنجاح!",
    en: "Haqqania Library app installed!",
  },
  dismiss: { ur: "بند کریں", ar: "إخفاء", en: "Dismiss" },
  offlineNotice: {
    ur: "انٹرنیٹ منقطع ہے — محفوظ شدہ صفحات دکھائے جا رہے ہیں",
    ar: "لا يوجد اتصال بالإنترنت — يتم عرض الصفحات المحفوظة",
    en: "Offline — showing cached pages",
  },
  footerCopyright: {
    ur: "© دار العلوم حقانیہ، اکوڑہ خٹک",
    ar: "© دار العلوم حقانية، أكورة ختك",
    en: "© Darul Uloom Haqqania, Akora Khattak",
  },
  devCreditLabel: {
    ur: "تیار کردہ:",
    ar: "تصميم وتطوير:",
    en: "Designed & Developed by",
  },
  devCreditName: {
    ur: "اویس احمد حقانی",
    ar: "أويس أحمد حقاني",
    en: "Awais Ahmad Haqqani",
  },
  scanCoverTitle: {
    ur: "کتاب کے سرورق سے تفصیلات لیں",
    ar: "استخراج البيانات من غلاف الكتاب",
    en: "Scan Book Cover",
  },
  scanCoverBtn: {
    ur: "سرورق اسکین کریں",
    ar: "مسح غلاف الكتاب",
    en: "Scan Book Cover",
  },
  scanCoverDesc: {
    ur: "سرورق کی تصویر کھینچیں یا اپ لوڈ کریں تاکہ نام، مصنف، ناشر، فن اور جلد خودکار درج ہو جائیں۔",
    ar: "التقط صورة للغلاف أو ارفعها لتعبئة العنوان والمؤلف والناشر والفن والمجلدات تلقائياً.",
    en: "Take a photo or upload a cover image to auto-fill title, author, publisher, subject, volumes, and edition.",
  },
  scanTakePhoto: {
    ur: "کیمرے سے تصویر لیں",
    ar: "التقاط صورة بالكاميرا",
    en: "Take Photo with Camera",
  },
  scanUploadPhoto: {
    ur: "تصویر اپ لوڈ کریں",
    ar: "رفع صورة الغلاف",
    en: "Upload Cover Image",
  },
  scanReading: {
    ur: "سرورق پڑھا جا رہا ہے…",
    ar: "جارٍ قراءة غلاف الكتاب…",
    en: "Reading book cover…",
  },
  scanSuccess: {
    ur: "سرورق سے تفصیلات درج کر دی گئیں — براہ کرم جانچ لیں اور الماری نمبر لکھ کر محفوظ کریں۔",
    ar: "تم استخراج البيانات وتعبئة الحقول — يرجى المراجعة وإدخال رقم الرف ثم الحفظ.",
    en: "Details filled from cover — please review, enter the shelf/rack, and save.",
  },
  scanNoDetails: {
    ur: "تصویر سے واضح متن نہیں پڑھا جا سکا۔ براہ کرم زیادہ روشن اور واضح تصویر آزمائیں۔",
    ar: "لم يتم قراءة نص واضح من الصورة. يرجى المحاولة بصورة أوضح وأفضل إضاءة.",
    en: "No readable text found on the cover. Please try a clearer, well-lit photo.",
  },
  scanError: {
    ur: "سرورق اسکین کرنے میں مسئلہ پیش آیا۔ براہ کرم دوبارہ کوشش کریں یا تفصیلات خود درج کریں۔",
    ar: "تعذر قراءة غلاف الكتاب حالياً. يرجى المحاولة مرة أخرى أو إدخال البيانات يدوياً.",
    en: "Could not scan the book cover. Please try again or enter the details manually.",
  },
  scanErrRateLimit: {
    ur: "اس وقت بہت زیادہ درخواستیں آ رہی ہیں۔ براہ کرم تھوڑی دیر بعد دوبارہ کوشش کریں۔",
    ar: "تم تجاوز حد الطلبات مؤقتاً. يرجى المحاولة مرة أخرى بعد قليل.",
    en: "Too many scan requests right now. Please wait a moment and try again.",
  },
  scanErrAuth: {
    ur: "سرورق اسکین کرنے کے لیے منتظم کا دوبارہ داخل ہونا ضروری ہے۔",
    ar: "يرجى تسجيل الدخول بحساب الإدارة لاستخدام ماسح الأغلفة.",
    en: "Please sign in again as a librarian to scan book covers.",
  },
  scanErrService: {
    ur: "اسکین سروس اس وقت دستیاب نہیں ہے۔ براہ کرم تھوڑی دیر بعد کوشش کریں یا تفصیلات خود درج کریں۔",
    ar: "خدمة قراءة الأغلفة غير متوفرة حالياً. يرجى المحاولة لاحقاً أو إدخال البيانات يدوياً.",
    en: "Cover scanning service is temporarily unavailable. Please try again shortly or enter details manually.",
  },
  scanErrImage: {
    ur: "یہ تصویر پڑھی نہیں جا سکی۔ براہ کرم واضح JPEG یا PNG تصویر منتخب کریں۔",
    ar: "تعذر معالجة هذه الصورة. يرجى اختيار صورة واضحة بصيغة JPEG أو PNG.",
    en: "Could not process this photo. Please choose a clear JPEG or PNG image.",
  },
  scanUseAsCover: {
    ur: "یہ تصویر سرورق کے طور پر لگائیں",
    ar: "استخدام هذه الصورة كغلاف للكتاب",
    en: "Use scanned photo as book cover",
  },
  scanCoverApplied: {
    ur: "تصویر سرورق پر لگ گئی",
    ar: "تم تعيين صورة الغلاف",
    en: "Cover photo applied",
  },
  scanExtractedVolNote: {
    ur: "سرورق پر درج جلد",
    ar: "المجلد المطبوع على الغلاف",
    en: "Volume printed on cover",
  },
  timingsTab: { ur: "اوقاتِ کار", ar: "أوقات العمل", en: "Library Timings" },
  timingsEditorTitle: { ur: "اوقاتِ کار کی ترتیب", ar: "إدارة أوقات عمل المكتبة", en: "Library Timings Settings" },
  timingsEditorDesc: {
    ur: "کتب خانے کے اوقاتِ کار اردو، عربی اور انگریزی میں ترمیم کریں۔ محفوظ کرنے کے بعد یہ فوری طور پر عوامی صفحے پر اپ ڈیٹ ہو جائیں گے۔",
    ar: "عدّل أوقات عمل المكتبة باللغات الأردية والعربية والإنجليزية، وستظهر التغييرات فوراً في الصفحة العامة بعد الحفظ.",
    en: "Edit library opening hours in Urdu, Arabic, and English. Saved updates appear immediately on the public About page.",
  },
  saveTimings: { ur: "اوقات محفوظ کریں", ar: "حفظ الأوقات", en: "Save Timings" },
  timingsSaved: { ur: "اوقاتِ کار محفوظ ہو گئے", ar: "تم حفظ أوقات العمل بنجاح", en: "Library timings saved" },
  timingsSaveErr: {
    ur: "اوقات محفوظ کرنے میں مسئلہ پیش آیا۔ براہ کرم دوبارہ کوشش کریں۔",
    ar: "تعذر حفظ أوقات العمل. يرجى المحاولة مرة أخرى.",
    en: "Could not save timings. Please try again.",
  },
  timingsResetDefaults: { ur: "اصل اوقات بحال کریں", ar: "استعادة الأوقات الافتراضية", en: "Reset to defaults" },
  timingsViewAbout: { ur: "عوامی صفحہ دیکھیں", ar: "عرض الصفحة العامة", en: "View public page" },
  langUrdu: { ur: "اردو", ar: "الأردية", en: "Urdu" },
  langArabic: { ur: "عربی", ar: "العربية", en: "Arabic" },
  langEnglish: { ur: "انگریزی", ar: "الإنجليزية", en: "English" },
  copiesTotalMinErr: {
    ur: "کل نسخے کم از کم 1 (مکمل عدد) ہونے چاہئیں",
    ar: "يجب أن يكون إجمالي النسخ عدداً صحيحاً لا يقل عن 1",
    en: "Total copies must be a whole number of at least 1",
  },
  copiesAvailMinErr: {
    ur: "دستیاب نسخے 0 یا اس سے زیادہ (مکمل عدد) ہونے چاہئیں",
    ar: "يجب أن تكون النسخ المتوفرة عدداً صحيحاً يساوي 0 أو أكثر",
    en: "Available copies must be a whole number of 0 or more",
  },
  volumesMinErr: {
    ur: "جلدوں کی تعداد کم از کم 1 (مکمل عدد) ہونی چاہیے",
    ar: "يجب أن يكون عدد المجلدات عدداً صحيحاً لا يقل عن 1",
    en: "Volumes must be a whole number of at least 1",
  },
  updateAvailableMsg: {
    ur: "ایپ کا نیا ورژن دستیاب ہے",
    ar: "يتوفر تحديث جديد للتطبيق",
    en: "A new version of the app is available",
  },
  updateNowBtn: {
    ur: "ابھی اپڈیٹ کریں",
    ar: "تحديث الآن",
    en: "Update Now",
  },
  updatingApp: {
    ur: "اپڈیٹ ہو رہا ہے…",
    ar: "جارٍ التحديث…",
    en: "Updating…",
  },
  devModalName: {
    ur: "اویس احمد",
    ar: "أويس أحمد",
    en: "Awais Ahmad",
  },
  devModalOrigin: {
    ur: "صوابی، خیبر پختونخوا",
    ar: "صوابي، خيبر بختونخوا",
    en: "Swabi, KPK",
  },
  devModalIntro: {
    ur: "میں اویس احمد ہوں، میرا تعلق صوابی، خیبر پختونخوا سے ہے۔ جب میں نے یہ ایپ تیار کی تو میں درسِ نظامی کے ساتویں سال (سابعہ) کا طالب علم تھا۔ میں نے یہ ایپ مدرسہ کے لیے ایک یادگار اور علمی خدمت کے طور پر تیار کی ہے۔",
    ar: "أنا أويس أحمد من صوابي، خيبر بختونخوا، وكنت طالباً في السنة السابعة من درس نظامي عندما طورت هذا التطبيق. وقد أعددت هذا التطبيق ليكون ذكرى طيبة ومساهمة متواضعة في خدمة المدرسة.",
    en: "I am Awais Ahmad from Swabi, KPK, and I was a 7th-year student of Dars-e-Nizami when I developed this application. I built this app as a keepsake and humble contribution to the Madrassa.",
  },
  devModalContactHeading: {
    ur: "رابطہ",
    ar: "التواصل",
    en: "Contact",
  },
  devModalContactLead: {
    ur: "اگر آپ اپنے کاروبار یا ادارے کے لیے کوئی ایپ یا ویب سائٹ بنوانا چاہتے ہیں تو رابطہ کریں:",
    ar: "إذا كنت ترغب في تصميم تطبيق أو موقع إلكتروني لعملك أو مؤسستك، يمكنك التواصل معي:",
    en: "If you want an app or website for your business or institute, feel free to get in touch:",
  },
  devModalWhatsapp: {
    ur: "واٹس ایپ",
    ar: "واتساب",
    en: "WhatsApp",
  },
  devModalGmail: {
    ur: "جی میل",
    ar: "البريد الإلكتروني",
    en: "Gmail",
  },
  devModalCopyEmail: {
    ur: "کاپی",
    ar: "نسخ",
    en: "Copy",
  },
  devModalCopiedEmail: {
    ur: "کاپی ہو گیا",
    ar: "تم النسخ",
    en: "Copied",
  },
  qrLabelsTab: { ur: "کیو آر اسٹیکرز پرنٹ کریں", ar: "طباعة ملصقات QR", en: "Print QR Labels" },
  qrStudioTitle: { ur: "A4 اسٹیکرز پرنٹ اسٹوڈیو", ar: "استوديو طباعة ملصقات A4", en: "A4 Label Print Studio" },
  qrStudioSubtitle: {
    ur: "کتابوں اور الماریوں کے لیے A4 اسٹیکر شیٹس تیار اور پرنٹ کریں۔ ریک کے مطابق فلٹر کریں، کتابیں منتخب کریں اور اسٹیکر کا سائز چنیں۔",
    ar: "جهّز واطبع أوراق ملصقات بحجم A4 للكتب والرفوف. صفِّ حسب رقم الرف، واختر الكتب وحجم الملصق.",
    en: "Prepare and bulk-print A4 sticker sheets for books and shelves. Filter by rack, select books, and choose your label layout.",
  },
  qrFilterRackLabel: { ur: "ریک نمبر", ar: "رقم الرف", en: "Rack No." },
  qrAllRacks: { ur: "تمام ریک", ar: "جميع الرفوف", en: "All Racks" },
  qrSearchBooksPh: {
    ur: "کتاب، مصنف، ریک نمبر یا نمبر شمار تلاش کریں…",
    ar: "ابحث باسم الكتاب أو المؤلف أو رقم الرف أو الرقم التسلسلي…",
    en: "Search by title, author, rack no., or serial no.…",
  },
  qrSelectAllFiltered: { ur: "سب منتخب کریں", ar: "تحديد الكل", en: "Select All" },
  qrDeselectAll: { ur: "انتخاب صاف کریں", ar: "إلغاء التحديد", en: "Clear Selection" },
  qrSelectedCount: { ur: "منتخب اسٹیکرز", ar: "ملصقاً محدداً", en: "labels selected" },
  qrPagesEstimate: { ur: "A4 صفحات", ar: "صفحة A4", en: "A4 pages" },
  qrSizeLabel: { ur: "اسٹیکر کا سائز", ar: "حجم الملصق", en: "Label Size" },
  qrSizeStandard: {
    ur: "معیاری (3×8 · 24 فی صفحہ)",
    ar: "قياسي (3×8 · 24/صفحة)",
    en: "Standard (3×8 · 24 / A4)",
  },
  qrSizeLarge: {
    ur: "بڑا الماری / ریک (2×5 · 10 فی صفحہ)",
    ar: "كبير للرفوف (2×5 · 10/صفحة)",
    en: "Large Shelf/Spine (2×5 · 10 / A4)",
  },
  qrPrintSheetBtn: { ur: "پرنٹ کریں", ar: "طباعة الورقة", en: "Print Sheet" },
  qrBookPickerTitle: { ur: "کتابیں منتخب کریں", ar: "اختر الكتب للطباعة", en: "Select Books" },
  qrPreviewTitle: { ur: "A4 پرنٹ پیش منظر", ar: "معاينة ورقة A4 للطباعة", en: "A4 Print Preview" },
  qrNoneSelected: {
    ur: "اسٹیکر شیٹ دیکھنے اور پرنٹ کرنے کے لیے اوپر سے کم از کم ایک کتاب منتخب کریں۔",
    ar: "يرجى تحديد كتاب واحد على الأقل من القائمة أعلاه لمعاينة الملصقات وطباعتها.",
    en: "Select at least one book above to preview and print your sticker sheet.",
  },
  qrStickerHeader: {
    ur: "دار العلوم حقانیہ • کتب خانہ",
    ar: "دار العلوم حقانية • المكتبة",
    en: "Darul Uloom Haqqania • Library",
  },
  qrStickerRackPrefix: { ur: "ریک:", ar: "الرف:", en: "Rack:" },
  qrShowBooksList: { ur: "فہرست دکھائیں", ar: "إظهار القائمة", en: "Show List" },
  qrHideBooksList: { ur: "فہرست چھپائیں", ar: "إخفاء القائمة", en: "Hide List" },
  qrLayoutPresets: { ur: "A4 لے آؤٹ", ar: "تخطيط ورقة A4", en: "A4 Layout Presets" },
  qrColumnsLabel: { ur: "کالم (1–3)", ar: "الأعمدة (1–3)", en: "Columns (1–3)" },
  qrRowsLabel: { ur: "قطاریں (3–8)", ar: "الصفوف (3–8)", en: "Rows (3–8)" },
  qrPerPageUnit: { ur: "فی صفحہ", ar: "لكل صفحة", en: "/ page" },
  qrPreset2x5: { ur: "2×5 · بڑا الماری لیبل", ar: "2×5 · ملصق رف كبير", en: "2×5 · Extra-Large Shelf" },
  qrPreset2x7: { ur: "2×7 · تجویز کردہ (متوازن سائز)", ar: "2×7 · موصى به (حجم متوازن)", en: "2×7 · Recommended Standard" },
  qrPreset3x6: { ur: "3×6 · درمیانہ کتاب لیبل", ar: "3×6 · ملصق كتاب متوسط", en: "3×6 · Medium Book" },
  qrPreset3x7: { ur: "3×7 · مختصر کتاب لیبل", ar: "3×7 · ملصق كتاب مدمج", en: "3×7 · Compact Book" },
  splashTitle: {
    ur: "دار العلوم حقانیہ • کتب خانہ",
    ar: "دار العلوم حقانية • المكتبة",
    en: "Darul Uloom Haqqania • Library",
  },
  splashAriaLabel: {
    ur: "کتب خانہ دار العلوم حقانیہ لوڈ ہو رہا ہے",
    ar: "جارٍ فتح مكتبة دار العلوم حقانية",
    en: "Opening Darul Uloom Haqqania Library",
  },
  analyticsCardTitle: {
    ur: "ایپ صارفین اور ڈاؤن لوڈز",
    ar: "مستخدمو التطبيق والتنزيلات",
    en: "App Users & Downloads",
  },
  analyticsInstalledUsers: {
    ur: "انسٹال شدہ صارفین",
    ar: "مستخدمو التطبيق المثبت",
    en: "Installed App Users",
  },
  analyticsTotalVisitors: {
    ur: "کل صارفین",
    ar: "إجمالي الزوار الفريدين",
    en: "Total Unique Visitors",
  },
  analyticsActive7d: {
    ur: "گزشتہ 7 دنوں میں فعال",
    ar: "النشطون آخر 7 أيام",
    en: "Active Last 7 Days",
  },
  analyticsApkDownloads: {
    ur: "APK ڈاؤن لوڈز (GitHub)",
    ar: "تنزيلات APK (GitHub)",
    en: "GitHub APK Downloads",
  },
  analyticsAndroid: {
    ur: "اینڈرائیڈ",
    ar: "أندرويد",
    en: "Android",
  },
  analyticsIphone: {
    ur: "آئی فون",
    ar: "آيفون",
    en: "iPhone",
  },
  analyticsRefresh: {
    ur: "تازہ کریں",
    ar: "تحديث",
    en: "Refresh",
  },
  analyticsApkShort: {
    ur: "APK ڈاؤن لوڈز",
    ar: "تنزيلات APK",
    en: "GitHub APK Downloads",
  },
  adminTabBooks: {
    ur: "کتابوں کا انتظام",
    ar: "الكتب",
    en: "Books",
  },
  adminTabQr: {
    ur: "کیو آر اسٹیکرز",
    ar: "ملصقات QR",
    en: "Print QR Labels",
  },
  adminTabSettings: {
    ur: "ترتیبات و ریکارڈ",
    ar: "الإعدادات والسجل",
    en: "Settings & Logs",
  },
  activityLogTab: {
    ur: "تبدیلیوں کا ریکارڈ",
    ar: "سجل النشاط",
    en: "Activity Log",
  },
  viewPublicSiteShort: {
    ur: "عوامی صفحہ",
    ar: "الموقع العام",
    en: "View Public Site",
  },
  logoutShort: {
    ur: "باہر نکلیں",
    ar: "خروج",
    en: "Logout",
  },
  addNewBook: {
    ur: "نئی کتاب شامل کریں",
    ar: "إضافة كتاب جديد",
    en: "Add New Book",
  },
  importExcelCsv: {
    ur: "ایکسل / CSV سے درآمد",
    ar: "استيراد Excel / CSV",
    en: "Import Excel / CSV",
  },
  downloadBackupBtn: {
    ur: "بیک اپ ڈاؤن لوڈ کریں",
    ar: "تحميل النسخة الاحتياطية",
    en: "Download Backup",
  },
  adminStatsTab: {
    ur: "اعداد و شمار",
    ar: "الإحصائيات",
    en: "App Stats",
  },
  analyticsSubtitle: {
    ur: "رازداری کے تحفظ کے ساتھ ایپ انسٹالیشن، صارفین اور APK ڈاؤن لوڈز کا خلاصہ",
    ar: "ملخص مبسط لمستخدمي التطبيق وتثبيتاته وتنزيلات APK مع الحفاظ على الخصوصية",
    en: "Privacy-friendly overview of app installations, active visitors, and APK downloads",
  },
  analyticsPlatformBreakdown: {
    ur: "پلیٹ فارم کے لحاظ سے تقسیم",
    ar: "التوزيع حسب المنصة",
    en: "Platform Breakdown",
  },
  analyticsAndroidApp: {
    ur: "اینڈرائیڈ ایپ",
    ar: "تطبيق أندرويد",
    en: "Android App",
  },
  analyticsIosApp: {
    ur: "آئی فون (iOS) ایپ",
    ar: "تطبيق آيفون (iOS)",
    en: "iPhone (iOS) App",
  },
  analyticsWebBrowser: {
    ur: "ویب براؤزر",
    ar: "متصفح الويب",
    en: "Web Browser",
  },
  analyticsNoDataYet: {
    ur: "ابھی تک کوئی صارف ریکارڈ نہیں ہوا",
    ar: "لم يتم تسجيل أي زيارات بعد",
    en: "No visitor sessions recorded yet",
  },
  donateNav: {
    ur: "کتاب ہدیہ کریں",
    ar: "إهداء كتاب",
    en: "Donate a Book",
  },
  donateTitle: {
    ur: "کتاب ہدیہ / وقف کریں",
    ar: "إهداء أو وقف كتاب",
    en: "Donate / Waqf a Book",
  },
  donateSubtitle: {
    ur: "کتب خانہ دار العلوم حقانیہ کے علمی ذخیرے میں کتابیں ہدیہ یا وقف کر کے صدقہ جاریہ میں حصہ لیں۔",
    ar: "ساهم في الصدقة الجارية بإهداء أو وقف الكتب إلى رصيد مكتبة دار العلوم حقانية.",
    en: "Contribute to the Darul Uloom Haqqania Central Library collection by donating or making Waqf of books.",
  },
  donorDetailsHeading: {
    ur: "ہدیہ کنندہ کی تفصیلات",
    ar: "بيانات المتبرع / الواقف",
    en: "Donor Details",
  },
  donateBookDetailsHeading: {
    ur: "کتاب کی تفصیلات",
    ar: "بيانات الكتاب",
    en: "Book Details",
  },
  donorName: {
    ur: "نام",
    ar: "الاسم الكامل",
    en: "Donor Name",
  },
  donorNamePh: {
    ur: "اپنا پورا نام درج کریں",
    ar: "اكتب اسمك الكامل",
    en: "Enter your full name",
  },
  donorPhone: {
    ur: "فون / واٹس ایپ نمبر",
    ar: "رقم الهاتف / واتساب",
    en: "Phone / WhatsApp",
  },
  donorPhonePh: {
    ur: "+92 300 0000000",
    ar: "+92 300 0000000",
    en: "+92 300 0000000",
  },
  donorEmail: {
    ur: "ای میل (اختیاری)",
    ar: "البريد الإلكتروني (اختياري)",
    en: "Email (optional)",
  },
  donorCityAddress: {
    ur: "شہر / پتہ",
    ar: "المدينة / العنوان",
    en: "City / Address",
  },
  donorCityAddressPh: {
    ur: "شہر، ضلع یا مکمل پتہ",
    ar: "المدينة أو العنوان الكامل",
    en: "City, district, or full address",
  },
  publicationYear: {
    ur: "سن اشاعت",
    ar: "سنة النشر",
    en: "Publication Year",
  },
  donateCopies: {
    ur: "نسخوں کی تعداد",
    ar: "عدد النسخ",
    en: "Copies",
  },
  donateNotesPh: {
    ur: "کتاب کی حالت، جلد یا دیگر تفصیلات (اختیاری)",
    ar: "حالة الكتاب أو أي ملاحظات إضافية (اختياري)",
    en: "Book condition or any additional notes (optional)",
  },
  donateSubmit: {
    ur: "ہدیہ کی درخواست جمع کریں",
    ar: "إرسال طلب الإهداء",
    en: "Submit Book Donation",
  },
  donateSubmitting: {
    ur: "جمع ہو رہا ہے…",
    ar: "جارٍ الإرسال…",
    en: "Submitting…",
  },
  donateSuccessTitle: {
    ur: "جزاکم اللہ خیراً! آپ کی درخواست موصول ہو گئی ہے",
    ar: "جزاكم الله خيراً! تم استلام طلب الإهداء بنجاح",
    en: "Jazakumullahu Khairan! Your donation has been received",
  },
  donateSuccessDesc: {
    ur: "کتب خانے کی انتظامیہ آپ کی ہدیہ کردہ کتاب کا جائزہ لے کر جلد رابطہ کرے گی۔",
    ar: "ستراجع إدارة المكتبة طلبكم وتتواصل معكم قريباً إن شاء الله.",
    en: "The library administration will review your submission and get in touch soon.",
  },
  donateAnother: {
    ur: "ایک اور کتاب ہدیہ کریں",
    ar: "إهداء كتاب آخر",
    en: "Donate Another Book",
  },
  donateErrRequired: {
    ur: "براہ کرم نام، فون نمبر اور کتاب کا نام ضرور درج کریں۔",
    ar: "يرجى إدخال الاسم ورقم الهاتف وعنوان الكتاب.",
    en: "Please enter your name, phone number, and the book title.",
  },
  donateErrEmail: {
    ur: "براہ کرم درست ای میل پتہ درج کریں۔",
    ar: "يرجى إدخال بريد إلكتروني صحيح.",
    en: "Please enter a valid email address.",
  },
  donateErrCopies: {
    ur: "نسخوں کی تعداد کم از کم 1 (مکمل عدد) ہونی چاہیے۔",
    ar: "يجب أن يكون عدد النسخ عدداً صحيحاً لا يقل عن 1.",
    en: "Copies must be a whole number of at least 1.",
  },
  donateErrFailed: {
    ur: "درخواست جمع کرنے میں مسئلہ پیش آیا۔ براہ کرم دوبارہ کوشش کریں۔",
    ar: "تعذر إرسال الطلب حالياً. يرجى المحاولة مرة أخرى.",
    en: "Could not submit your donation. Please try again.",
  },
  adminTabDonations: {
    ur: "ہدیہ کتب",
    ar: "تبرعات الكتب",
    en: "Donations",
  },
  donationsAdminTitle: {
    ur: "ہدیہ / وقف شدہ کتابیں",
    ar: "طلبات إهداء ووقف الكتب",
    en: "Book Donations & Waqf",
  },
  donationsAdminDesc: {
    ur: "ہدیہ یا وقف کی گئی کتابوں کی درخواستیں دیکھیں اور ان کی کیفیت اپ ڈیٹ کریں۔",
    ar: "مراجعة طلبات إهداء ووقف الكتب الواردة وتحديث حالتها.",
    en: "Review submitted book donations and update their review status.",
  },
  donationsFilterAll: {
    ur: "تمام",
    ar: "الكل",
    en: "All",
  },
  donationStatusPending: {
    ur: "زیرِ غور",
    ar: "قيد الانتظار",
    en: "Pending",
  },
  donationStatusReceived: {
    ur: "موصول ہو گئی",
    ar: "تم الاستلام",
    en: "Received",
  },
  donationStatusAdded: {
    ur: "شامل شدہ",
    ar: "مضاف",
    en: "Added",
  },
  donationStatusLabel: {
    ur: "کیفیت",
    ar: "الحالة",
    en: "Status",
  },
  donationsEmpty: {
    ur: "اس وقت کوئی ہدیہ درخواست موجود نہیں ہے۔",
    ar: "لا توجد طلبات إهداء حالياً.",
    en: "No donation submissions found.",
  },
  donationsSearchPh: {
    ur: "کتاب، ہدیہ کنندہ، فون یا شہر تلاش کریں…",
    ar: "ابحث بعنوان الكتاب أو اسم المتبرع أو الهاتف…",
    en: "Search by book, donor, phone, or city…",
  },
  donationsUpdated: {
    ur: "کیفیت اپ ڈیٹ ہو گئی",
    ar: "تم تحديث الحالة",
    en: "Status updated",
  },
  donationsAddToCatalogue: {
    ur: "کتب خانے میں شامل کریں",
    ar: "إضافة إلى الفهرس",
    en: "Add to Catalogue",
  },
  donationSubmittedOn: {
    ur: "تاریخِ درخواست",
    ar: "تاريخ الإرسال",
    en: "Submitted",
  },
  donationDeleteConfirm: {
    ur: "کیا آپ واقعی یہ ہدیہ درخواست حذف کرنا چاہتے ہیں؟",
    ar: "هل تريد حذف طلب الإهداء هذا نهائياً؟",
    en: "Delete this donation record?",
  },
  donationDeleted: {
    ur: "ہدیہ درخواست حذف ہو گئی",
    ar: "تم حذف طلب الإهداء",
    en: "Donation record deleted",
  },
  donationDeleting: {
    ur: "حذف ہو رہا ہے…",
    ar: "جارٍ الحذف…",
    en: "Deleting…",
  },
  donationDeleteErr: {
    ur: "ہدیہ درخواست حذف کرنے میں مسئلہ پیش آیا۔",
    ar: "تعذر حذف طلب الإهداء.",
    en: "Could not delete donation record.",
  },
  adminTabIssues: {
    ur: "اجرائے کتب",
    ar: "إعارة الكتب",
    en: "Issued Books",
  },
  issuesTitle: {
    ur: "اجرائے کتب اور واپسی",
    ar: "إعارة الكتب وإرجاعها",
    en: "Issued Books & Circulation",
  },
  issuesSubtitle: {
    ur: "طلبہ، اساتذہ اور دیگر قارئین کو کتابیں جاری کریں اور واپسی کا ریکارڈ محفوظ رکھیں۔",
    ar: "إعارة الكتب للطلاب والأساتذة وغيرهم ومتابعة إرجاعها وتحديث النسخ تلقائياً.",
    en: "Issue books to students, teachers, and other readers and track returns with automatic copy syncing.",
  },
  issuesStatIssued: {
    ur: "جاری شدہ",
    ar: "مُعارة حالياً",
    en: "Currently Issued",
  },
  issuesStatOverdue: {
    ur: "تاخیر شدہ",
    ar: "متأخرة",
    en: "Overdue",
  },
  issuesStatReturned: {
    ur: "واپس شدہ",
    ar: "مُرجعة",
    en: "Returned",
  },
  issuesFilterAll: {
    ur: "تمام",
    ar: "الكل",
    en: "All",
  },
  issueBookHeading: {
    ur: "کتاب جاری کریں",
    ar: "إعارة كتاب",
    en: "Issue a Book",
  },
  issueSelectBook: {
    ur: "کتاب منتخب کریں",
    ar: "اختر الكتاب",
    en: "Select Book",
  },
  issueBookSearchPh: {
    ur: "کتاب کا نام، مصنف، نمبر شمار یا الماری تلاش کریں…",
    ar: "ابحث باسم الكتاب أو المؤلف أو الرقم التسلسلي أو الرف…",
    en: "Search by book title, author, serial no., or rack…",
  },
  issueNoBooksAvail: {
    ur: "کوئی دستیاب کتاب نہیں ملی",
    ar: "لم يتم العثور على كتب متوفرة",
    en: "No available books found",
  },
  issueChangeBook: {
    ur: "تبدیل کریں",
    ar: "تغيير",
    en: "Change",
  },
  issueCopiesLeft: {
    ur: "دستیاب نسخے",
    ar: "النسخ المتوفرة",
    en: "Available",
  },
  issueBorrowerType: {
    ur: "قاری کی قسم",
    ar: "فئة المستعير",
    en: "Borrower Type",
  },
  issueRoleStudent: {
    ur: "طالب علم",
    ar: "طالب",
    en: "Student",
  },
  issueRoleTeacher: {
    ur: "استاد",
    ar: "أستاذ",
    en: "Teacher",
  },
  issueRoleCustom: {
    ur: "دیگر / اپنی مرضی",
    ar: "أخرى / مخصص",
    en: "Other / Custom",
  },
  issueCustomRoleLabel: {
    ur: "قاری کا کردار / درجہ لکھیں",
    ar: "أدخل صفة المستعير",
    en: "Custom Borrower Role",
  },
  issueCustomRolePh: {
    ur: "مثلاً: مہمان، ملازم، محقق",
    ar: "مثال: ضيف، موظف، باحث",
    en: "e.g. Guest, Staff, Researcher",
  },
  issueBorrowerNameStudent: {
    ur: "طالب علم کا نام",
    ar: "اسم الطالب",
    en: "Student Name",
  },
  issueBorrowerNameTeacher: {
    ur: "استاد کا نام",
    ar: "اسم الأستاذ",
    en: "Teacher Name",
  },
  issueBorrowerNameCustom: {
    ur: "نام",
    ar: "الاسم",
    en: "Borrower Name",
  },
  issueBorrowerDeptStudent: {
    ur: "درجہ",
    ar: "الصف / المرحلة",
    en: "Class / Grade",
  },
  issueBorrowerDeptTeacher: {
    ur: "شعبہ / عہدہ",
    ar: "القسم / المنصب",
    en: "Department / Title",
  },
  issueBorrowerDeptCustom: {
    ur: "تفصیل / شناخت",
    ar: "التفاصيل / التعريف",
    en: "Details / ID",
  },
  issueBorrowerPhone: {
    ur: "فون / واٹس ایپ (اختیاری)",
    ar: "رقم الهاتف / واتساب (اختياري)",
    en: "Phone / WhatsApp (optional)",
  },
  issueDateLabel: {
    ur: "تاریخِ اجرا",
    ar: "تاريخ الإعارة",
    en: "Issue Date",
  },
  dueDateLabel: {
    ur: "واپسی کی تاریخ",
    ar: "تاريخ الإرجاع المتوقع",
    en: "Due Date",
  },
  returnedDateLabel: {
    ur: "واپس ہونے کی تاریخ",
    ar: "تاريخ الإرجاع الفعلي",
    en: "Returned Date",
  },
  issueSubmitBtn: {
    ur: "کتاب جاری کریں",
    ar: "إعارة الكتاب",
    en: "Issue Book",
  },
  issueSubmitting: {
    ur: "جاری ہو رہا ہے…",
    ar: "جارٍ التسجيل…",
    en: "Issuing…",
  },
  issueSuccessToast: {
    ur: "کتاب کامیابی سے جاری کر دی گئی",
    ar: "تمت إعارة الكتاب بنجاح",
    en: "Book issued successfully",
  },
  issueReturnBtn: {
    ur: "واپسی درج کریں",
    ar: "تسجيل الإرجاع",
    en: "Mark Returned",
  },
  issueReturning: {
    ur: "درج ہو رہا ہے…",
    ar: "جارٍ التسجيل…",
    en: "Returning…",
  },
  issueReturnSuccessToast: {
    ur: "کتاب کی واپسی درج ہو گئی اور دستیاب نسخوں میں اضافہ کر دیا گیا",
    ar: "تم تسجيل إرجاع الكتاب وتحديث عدد النسخ المتوفرة",
    en: "Book marked as returned and available copies updated",
  },
  issueLedgerHeading: {
    ur: "جاری شدہ اور واپس شدہ کتب کا ریکارڈ",
    ar: "سجل الكتب المعارة والمرجعة",
    en: "Active & Past Issues Ledger",
  },
  issueLedgerSearchPh: {
    ur: "قاری کا نام، فون یا کتاب کا نام تلاش کریں…",
    ar: "ابحث باسم المستعير أو الهاتف أو عنوان الكتاب…",
    en: "Search by borrower name, phone, or book title…",
  },
  issueLedgerEmpty: {
    ur: "اس زمرے میں کوئی ریکارڈ موجود نہیں ہے۔",
    ar: "لا توجد سجلات إعارة في هذه القائمة.",
    en: "No borrowing records found.",
  },
  issueErrRequired: {
    ur: "براہ کرم کتاب، قاری کا نام اور مطلوبہ تاریخیں درج کریں۔",
    ar: "يرجى اختيار الكتاب وإدخال اسم المستعير والتواريخ المطلوبة.",
    en: "Please select a book, enter the borrower name, and provide valid dates.",
  },
  issueErrCustomRole: {
    ur: "براہ کرم قاری کا کردار یا قسم درج کریں۔",
    ar: "يرجى إدخال صفة المستعير المخصصة.",
    en: "Please enter the custom borrower role.",
  },
  issueErrNoCopies: {
    ur: "اس کتاب کے دستیاب نسخے ختم ہو چکے ہیں۔",
    ar: "لا توجد نسخ متوفرة حالياً من هذا الكتاب.",
    en: "No available copies left for this book.",
  },
  issueColBook: {
    ur: "کتاب",
    ar: "الكتاب",
    en: "Book",
  },
  issueColBorrower: {
    ur: "قاری",
    ar: "المستعير",
    en: "Borrower",
  },
  issueColDates: {
    ur: "تواریخ",
    ar: "التواريخ",
    en: "Dates",
  },
  issueColStatus: {
    ur: "کیفیت",
    ar: "الحالة",
    en: "Status",
  },
  issueColAction: {
    ur: "عمل",
    ar: "الإجراء",
    en: "Action",
  },
  adminTabAnalytics: {
    ur: "تجزیات",
    ar: "التحليلات",
    en: "Analytics",
  },
  siteAnalyticsTitle: {
    ur: "کتب خانہ ویب سائٹ تجزیات",
    ar: "تحليلات استخدام المكتبة",
    en: "Library Usage Analytics",
  },
  siteAnalyticsSubtitle: {
    ur: "رازداری کے تحفظ کے ساتھ زائرین، تلاش، دیکھی گئی کتابوں اور آلات کی تفصیلات",
    ar: "إحصائيات الزوار والبحث والكتب الأكثر مشاهدة والأجهزة مع الحفاظ الكامل على الخصوصية",
    en: "Privacy-friendly insights on visitors, search queries, popular books, languages, and devices",
  },
  siteAnalyticsRangeToday: {
    ur: "آج",
    ar: "اليوم",
    en: "Today",
  },
  siteAnalyticsRange7d: {
    ur: "گزشتہ 7 دن",
    ar: "آخر 7 أيام",
    en: "Last 7 Days",
  },
  siteAnalyticsRange30d: {
    ur: "گزشتہ 30 دن",
    ar: "آخر 30 يوماً",
    en: "Last 30 Days",
  },
  siteAnalyticsRangeAll: {
    ur: "مکمل ریکارڈ",
    ar: "كل الوقت",
    en: "All Time",
  },
  siteAnalyticsTotalVisitors: {
    ur: "کل زائرین",
    ar: "إجمالي الزوار",
    en: "Total Visitors",
  },
  siteAnalyticsNewVisitors: {
    ur: "نئے زائرین",
    ar: "الزوار الجدد",
    en: "New Visitors",
  },
  siteAnalyticsReturningVisitors: {
    ur: "واپس آنے والے زائرین",
    ar: "الزوار العائدون",
    en: "Returning Visitors",
  },
  siteAnalyticsTotalSearches: {
    ur: "کل تلاشیں",
    ar: "إجمالي عمليات البحث",
    en: "Total Searches",
  },
  siteAnalyticsAvgSearchesDay: {
    ur: "اوسط تلاش فی دن",
    ar: "معدل البحث يومياً",
    en: "Avg Searches / Day",
  },
  siteAnalyticsTotalBookViews: {
    ur: "کتابوں کے مشاہدات",
    ar: "مشاهدات الكتب",
    en: "Total Book Views",
  },
  siteAnalyticsDailyActivity: {
    ur: "روزانہ سرگرمی (آمد و تلاش)",
    ar: "النشاط اليومي (الزيارات والبحث)",
    en: "Daily Activity",
  },
  siteAnalyticsVisitsLabel: {
    ur: "آمد",
    ar: "الزيارات",
    en: "Visits",
  },
  siteAnalyticsSearchesLabel: {
    ur: "تلاش",
    ar: "البحث",
    en: "Searches",
  },
  siteAnalyticsTopQueries: {
    ur: "اہم تلاش کردہ الفاظ",
    ar: "أكثر عبارات البحث طلباً",
    en: "Top Search Queries",
  },
  siteAnalyticsAllQueries: {
    ur: "تمام",
    ar: "الكل",
    en: "All",
  },
  siteAnalyticsZeroResultsOnly: {
    ur: "بغیر نتیجہ تلاش",
    ar: "بحث بلا نتائج",
    en: "Zero-Result Only",
  },
  siteAnalyticsZeroResultBadge: {
    ur: "کوئی کتاب نہیں ملی",
    ar: "لا توجد نتائج",
    en: "0 results",
  },
  siteAnalyticsMissingHint: {
    ur: "نارنجی/سرخ نشان زدہ تلاشوں پر کتابیں موجود نہیں تھیں — کتب خانے میں اضافے کے لیے مفید",
    ar: "العبارات المميزة باللون الأحمر لم تُرجع نتائج — تساعد في معرفة الكتب المطلوبة غير المتوفرة",
    en: "Highlighted queries returned 0 results — useful for spotting missing books",
  },
  siteAnalyticsMostViewedBooks: {
    ur: "سب سے زیادہ دیکھی گئی کتابیں",
    ar: "الكتب الأكثر مشاهدة",
    en: "Most Viewed Books",
  },
  siteAnalyticsViewsUnit: {
    ur: "مرتبہ",
    ar: "مشاهدة",
    en: "views",
  },
  siteAnalyticsTimesUnit: {
    ur: "بار",
    ar: "مرة",
    en: "searches",
  },
  siteAnalyticsLanguageBreakdown: {
    ur: "زبانوں کی تقسیم",
    ar: "التوزيع حسب اللغة",
    en: "Language Breakdown",
  },
  siteAnalyticsDeviceBreakdown: {
    ur: "آلات کی تقسیم",
    ar: "التوزيع حسب الجهاز",
    en: "Device Breakdown",
  },
  siteAnalyticsDeviceMobile: {
    ur: "موبائل",
    ar: "هاتف محمول",
    en: "Mobile",
  },
  siteAnalyticsDeviceDesktop: {
    ur: "کمپیوٹر / ڈیسک ٹاپ",
    ar: "حاسوب مكتبي",
    en: "Desktop",
  },
  siteAnalyticsDeviceTablet: {
    ur: "ٹیبلٹ",
    ar: "جهاز لوحي",
    en: "Tablet",
  },
  siteAnalyticsNoEvents: {
    ur: "اس مدت میں کوئی ریکارڈ نہیں ملا",
    ar: "لا توجد بيانات مسجلة في هذه الفترة",
    en: "No analytics data recorded in this range yet",
  },
  siteAnalyticsNoZeroQueries: {
    ur: "اس مدت میں بغیر نتیجہ کوئی تلاش نہیں ہوئی",
    ar: "لا توجد عمليات بحث بلا نتائج في هذه الفترة",
    en: "No zero-result searches in this period",
  },
  siteAnalyticsLoadErr: {
    ur: "تجزیات لوڈ کرنے میں مسئلہ پیش آیا",
    ar: "تعذر تحميل بيانات التحليلات",
    en: "Could not load analytics data",
  },
  siteAnalyticsUniquePerDayHint: {
    ur: "یومیہ سیشن اور تلاشوں کا گراف",
    ar: "مخطط الزيارات وعمليات البحث اليومية",
    en: "Daily visits and search events",
  },
  siteAnalyticsPlatformBreakdown: {
    ur: "پلیٹ فارم اور آپریٹنگ سسٹم کی تقسیم",
    ar: "التوزيع حسب المنصة ونظام التشغيل",
    en: "Platform & OS Breakdown",
  },
  siteAnalyticsPlatformAndroidApp: {
    ur: "اینڈرائیڈ ایپ / APK",
    ar: "تطبيق أندرويد / APK",
    en: "Android App / APK",
  },
  siteAnalyticsPlatformAndroidWeb: {
    ur: "اینڈرائیڈ ویب",
    ar: "متصفح أندرويد",
    en: "Android Web",
  },
  siteAnalyticsPlatformAppleIos: {
    ur: "ایپل / iOS",
    ar: "أبل / iOS",
    en: "Apple / iOS",
  },
  siteAnalyticsPlatformIosHomeApp: {
    ur: "ہوم اسکرین ایپ",
    ar: "تطبيق الشاشة الرئيسية",
    en: "Home Screen app",
  },
  siteAnalyticsPlatformDesktopWeb: {
    ur: "ڈیسک ٹاپ ویب",
    ar: "متصفح الحاسوب",
    en: "Desktop Web",
  },
  siteAnalyticsOsBreakdownLabel: {
    ur: "آپریٹنگ سسٹم",
    ar: "أنظمة التشغيل",
    en: "Operating Systems",
  },
  publicScanRackTooltip: {
    ur: "کتاب کی تصویر سے الماری تلاش کریں",
    ar: "البحث عن الرف عبر صورة الغلاف",
    en: "Scan cover to find rack",
  },
  publicScanLoading: {
    ur: "کتاب کا سرورق پڑھا جا رہا ہے…",
    ar: "جارٍ قراءة غلاف الكتاب…",
    en: "Scanning book cover…",
  },
  publicScanModalTitle: {
    ur: "الماری / کتاب کی تلاش کا نتیجہ",
    ar: "نتيجة البحث عبر الغلاف",
    en: "Cover Scan Result",
  },
  publicScanDetectedTitle: {
    ur: "پڑھا گیا نام",
    ar: "العنوان المستخرج",
    en: "Detected title",
  },
  publicScanRackLabel: {
    ur: "الماری",
    ar: "الرف",
    en: "Rack",
  },
  publicScanRackUnassigned: {
    ur: "الماری نمبر درج نہیں",
    ar: "رقم الرف غير محدد",
    en: "Rack not assigned",
  },
  publicScanOpenDetails: {
    ur: "کتاب کی تفصیلات کھولیں",
    ar: "فتح تفاصيل الكتاب",
    en: "Open Book Details",
  },
  publicScanAnother: {
    ur: "دوبارہ اسکین کریں",
    ar: "مسح غلاف آخر",
    en: "Scan Another",
  },
  publicScanSearchManually: {
    ur: "دستی تلاش کریں",
    ar: "البحث يدوياً",
    en: "Search Manually",
  },
  publicScanNoMatchTitle: {
    ur: "کیٹلاگ میں اس کتاب کا عین ریکارڈ نہیں ملا",
    ar: "لم يتم العثور على مطابقة في الفهرس",
    en: "No matching book found in the catalogue",
  },
  publicScanNoMatchDesc: {
    ur: "آپ پڑھے گئے نام کے ذریعے سرچ بار میں دستی طور پر تلاش کر کے ملتی جلتی کتابیں دیکھ سکتے ہیں۔",
    ar: "يمكنك البحث يدوياً في شريط البحث باستخدام الاسم المستخرج للعثور على أقرب النتائج.",
    en: "You can search manually in the search bar using the detected title to check close matches.",
  },
  publicScanMultipleHint: {
    ur: "ملتی جلتی اہم کتابیں",
    ar: "أقرب الكتب المطابقة",
    en: "Top matching books",
  },
  publicScanAddBook: {
    ur: "کتاب شامل کریں",
    ar: "إضافة الكتاب",
    en: "Add Book",
  },
  publicScanDetectedPublisher: {
    ur: "ناشر",
    ar: "الناشر",
    en: "Publisher",
  },
  ocrDraftBannerTitle: {
    ur: "سرورق اسکین سے تفصیلات خودکار پُر کی گئی ہیں",
    ar: "تمت تعبئة الحقول تلقائياً من مسح الغلاف",
    en: "Fields pre-filled from cover scan",
  },
  ocrDraftBannerDesc: {
    ur: "براہِ کرم الماری نمبر، فن، نسخوں کی تعداد اور دیگر تفصیلات چیک کر کے محفوظ کریں۔",
    ar: "يرجى مراجعة رقم الرف والتصنيف وعدد النسخ والملاحظات ثم الحفظ.",
    en: "Please check and enter rack number, subject, copies, and notes before saving.",
  },
  ocrDraftClear: {
    ur: "ڈرافٹ صاف کریں",
    ar: "مسح المسودة",
    en: "Clear Draft",
  },
} as const;

export type Key = keyof typeof dict;

type I18nContextValue = {
  lang: Lang;
  isRtl: boolean;
  numLocale: string;
  dateLocale: string;
  setLang: (l: Lang) => void;
  t: (k: Key) => string;
  sub: (s: string) => string;
  lng: (s: string) => string;
  val: (s: string) => string;
};

const Ctx = createContext<I18nContextValue>(null!);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("ur");
  useEffect(() => {
    try {
      const s = localStorage.getItem("lang");
      if (s === "en" || s === "ur" || s === "ar") setLangState(s);
    } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "en" ? "ltr" : "rtl";
  }, [lang]);

  const setLang = (l: Lang) => {
    if (l !== lang) {
      void trackEvent("language_switch", l, { from: lang, to: l });
      void updateVisitorLanguage(l);
    }
    setLangState(l);
    try {
      localStorage.setItem("lang", l);
    } catch {}
  };

  const isRtl = lang !== "en";
  const numLocale = lang === "ur" ? "ur-PK-u-nu-latn" : lang === "ar" ? "ar-u-nu-latn" : "en-US";
  const dateLocale = lang === "ur" ? "ur-PK" : lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB";

  const t = (k: Key) => dict[k][lang];
  const sub = (s: string) => (lang === "en" ? SUBJECT_EN[s] ?? s : lang === "ar" ? SUBJECT_AR[s] ?? s : s);
  const lng = (s: string) => (lang === "en" ? LANGUAGE_EN[s] ?? s : lang === "ar" ? LANGUAGE_AR[s] ?? s : s);
  const val = (s: string) => (lang === "en" ? VALUE_EN[s] ?? s : lang === "ar" ? VALUE_AR[s] ?? s : s);

  return (
    <Ctx.Provider value={{ lang, isRtl, numLocale, dateLocale, setLang, t, sub, lng, val }}>
      {children}
    </Ctx.Provider>
  );
}

export const useI18n = () => useContext(Ctx);
