"use client";
import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { SUBJECT_EN, LANGUAGE_EN, VALUE_EN } from "./supabase";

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
  donateNav: { ur: "کتاب ہدیہ کریں", ar: "إهداء / وقف كتاب", en: "Donate a Book" },
  donateTitle: { ur: "کتاب ہدیہ / وقف کریں", ar: "إهداء / وقف كتاب", en: "Donate a Book" },
  donateKicker: {
    ur: "صدقۂ جاریہ · مرکزی کتب خانہ دار العلوم حقانیہ",
    ar: "صدقة جارية · المكتبة المركزية بدار العلوم حقانية",
    en: "Sadaqah Jariyah · Central Library, Darul Uloom Haqqania",
  },
  donateLead: {
    ur: "دار العلوم حقانیہ کے مرکزی کتب خانے کے لیے علمی، دینی اور نایاب کتابیں ہدیہ یا وقف کر کے طلبہ اور محققین کے لیے علم کا صدقۂ جاریہ قائم کریں۔ ذیل میں تفصیلات درج کریں، کتب خانے کی انتظامیہ جلد آپ سے رابطہ کرے گی۔",
    ar: "ساهم في إهداء أو وقف الكتب العلمية والشرعية والنادرة للمكتبة المركزية في دار العلوم حقانية لينتفع بها طلاب العلم والباحثون وتكون صدقة جارية. يرجى تعبئة البيانات أدناه وستتواصل معكم إدارة المكتبة قريباً.",
    en: "Contribute classical, scholarly, or rare Islamic books to the Central Library of Darul Uloom Haqqania for the benefit of students and researchers. Submit the details below and our library team will get in touch with you.",
  },
  donateAboutCta: { ur: "کتب خانے کو کتاب ہدیہ کریں", ar: "أهدِ كتاباً إلى المكتبة", en: "Donate a Book to the Library" },
  donateDonorSection: { ur: "ہدیہ کنندہ کی تفصیلات", ar: "بيانات المُهدي", en: "Donor Details" },
  donateBookSection: { ur: "کتاب کی تفصیلات", ar: "بيانات الكتاب", en: "Book Details" },
  donorName: { ur: "نام ہدیہ کنندہ", ar: "اسم المُهدي", en: "Donor Name" },
  donorNamePh: { ur: "اپنا مکمل نام لکھیں", ar: "أدخل اسمك الكامل", en: "Enter your full name" },
  donorPhone: { ur: "فون یا واٹس ایپ نمبر", ar: "رقم الهاتف أو الواتساب", en: "Phone / WhatsApp Number" },
  donorPhonePh: { ur: "+92 300 1234567", ar: "+92 300 1234567", en: "+92 300 1234567" },
  donorEmail: { ur: "ای میل (اختیاری)", ar: "البريد الإلكتروني (اختياري)", en: "Email (Optional)" },
  donorEmailPh: { ur: "example@email.com", ar: "example@email.com", en: "example@email.com" },
  cityAddress: { ur: "شہر یا پتہ (اختیاری)", ar: "المدينة أو العنوان (اختياري)", en: "City / Address (Optional)" },
  cityAddressPh: { ur: "شہر، ضلع یا مکمل پتہ", ar: "المدينة أو المديرية أو العنوان الكامل", en: "City, district, or street address" },
  donateBookTitle: { ur: "کتاب کا نام", ar: "عنوان الكتاب أو الكتب", en: "Book Title(s)" },
  donateBookTitlePh: { ur: "کتاب یا کتابوں کے نام لکھیں", ar: "اكتب عنوان الكتاب أو الكتب", en: "Enter book title or titles" },
  donateSubject: { ur: "فن یا موضوع (اختیاری)", ar: "الفن / الموضوع (اختياري)", en: "Subject (Optional)" },
  donateSubjectPh: { ur: "مثلاً: تفسیر، حدیث، فقہ، تاریخ", ar: "مثال: التفسير، الحديث، الفقه، التاريخ", en: "e.g. Tafsir, Hadith, Fiqh, History" },
  donateVolumes: { ur: "تعداد جلدیں (اختیاری)", ar: "عدد المجلدات (اختياري)", en: "Number of Volumes (Optional)" },
  donateBookType: { ur: "مطبوعہ یا قلمی (اختیاری)", ar: "مطبوع أم مخطوط (اختياري)", en: "Printed or Manuscript (Optional)" },
  deliveryMethod: { ur: "ترسیل کا طریقہ", ar: "طريقة التسليم", en: "Delivery Method" },
  deliveryDropOff: { ur: "جامعہ میں خود پہنچانا", ar: "تسليم مباشر في الجامعة", en: "Drop-off at Jamia" },
  deliveryCourier: { ur: "بذریعہ کوریئر", ar: "عبر البريد / الشحن", en: "Courier" },
  deliveryPickup: { ur: "وصولی کی درخواست", ar: "طلب استلام", en: "Request Pickup" },
  donateNotes: { ur: "مزید تفصیلات (اختیاری)", ar: "ملاحظات إضافية (اختياري)", en: "Additional Notes (Optional)" },
  donateNotesPh: {
    ur: "کتاب کی حالت، اشاعت یا ترسیل کے حوالے سے کوئی خاص بات",
    ar: "حالة الكتاب أو الطبعة أو أي تعليمات خاصة بالتسليم أو الاستلام",
    en: "Condition, edition, or any pickup/delivery instructions",
  },
  donateSubmit: { ur: "ہدیہ کی درخواست جمع کروائیں", ar: "إرسال طلب الإهداء", en: "Submit Book Donation" },
  donateSubmitting: { ur: "جمع ہو رہا ہے…", ar: "جارٍ الإرسال…", en: "Submitting…" },
  donateRequiredErr: {
    ur: "براہ کرم نام، فون نمبر اور کتاب کا نام ضرور درج کریں۔",
    ar: "يرجى إدخال اسم المُهدي ورقم الهاتف أو الواتساب وعنوان الكتاب.",
    en: "Please enter your name, phone/WhatsApp number, and the book title.",
  },
  donateEmailErr: {
    ur: "براہ کرم درست ای میل پتہ درج کریں۔",
    ar: "يرجى إدخال بريد إلكتروني صحيح.",
    en: "Please enter a valid email address.",
  },
  donateSubmitErr: {
    ur: "درخواست جمع کروانے میں مسئلہ پیش آیا۔ براہ کرم دوبارہ کوشش کریں۔",
    ar: "تعذر إرسال طلب الإهداء حالياً. يرجى المحاولة مرة أخرى.",
    en: "Could not submit your donation right now. Please try again.",
  },
  donateSuccessTitle: {
    ur: "جزاکم اللہ خیراً — آپ کی درخواست موصول ہو گئی",
    ar: "جزاكم الله خيراً — تم استلام طلب الإهداء",
    en: "JazakAllah Khayr — Donation Submitted",
  },
  donateSuccessBody: {
    ur: "دار العلوم حقانیہ کے مرکزی کتب خانے میں کتاب ہدیہ کرنے کے لیے آپ کا شکریہ۔ ہماری انتظامیہ جلد دیے گئے فون نمبر یا ای میل پر آپ سے رابطہ کرے گی۔",
    ar: "شكراً لمبادرتكم بإهداء كتاب للمكتبة المركزية في دار العلوم حقانية. ستتواصل معكم إدارة المكتبة قريباً عبر رقم الهاتف أو البريد الإلكتروني المذكور.",
    en: "Thank you for offering a book to the Central Library of Darul Uloom Haqqania. Our library team will contact you shortly via the phone number or email you provided.",
  },
  donateAnother: { ur: "مزید کتاب ہدیہ کریں", ar: "إهداء كتاب آخر", en: "Donate Another Book" },
  donationsTab: { ur: "ہدیہ کتب", ar: "الكتب المهداة", en: "Donations" },
  donationsTitle: { ur: "ہدیہ و وقف کتب کی درخواستیں", ar: "طلبات إهداء ووقف الكتب", en: "Book Donation Submissions" },
  noDonations: { ur: "ابھی تک کوئی ہدیہ کی درخواست موصول نہیں ہوئی۔", ar: "لا توجد طلبات إهداء كتب بعد.", en: "No book donation submissions yet." },
  statusLabel: { ur: "کیفیت", ar: "الحالة", en: "Status" },
  statusPending: { ur: "زیر غور", ar: "قيد المراجعة", en: "Pending" },
  statusContacted: { ur: "رابطہ ہو گیا", ar: "تم التواصل", en: "Contacted" },
  statusReceived: { ur: "موصول ہو گئی", ar: "تم الاستلام", en: "Received" },
  statusCatalogued: { ur: "درج ہو گئی", ar: "تمت الفهرسة", en: "Catalogued" },
  addToCatalogue: { ur: "کتب خانے میں درج کریں", ar: "إضافة إلى فهرس الكتب", en: "Add to Catalogue" },
  confirmDelDonation: {
    ur: "کیا آپ واقعی ہدیہ کی یہ اندراج حذف کرنا چاہتے ہیں؟",
    ar: "هل تريد حذف طلب الإهداء هذا نهائياً؟",
    en: "Delete this donation submission permanently?",
  },
  allStatuses: { ur: "تمام درخواستیں", ar: "جميع الحالات", en: "All statuses" },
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
  donateRateLimitErr: {
    ur: "بہت زیادہ درخواستیں موصول ہو چکی ہیں۔ براہ کرم چند منٹ بعد دوبارہ کوشش کریں۔",
    ar: "تم إرسال طلبات كثيرة جداً. يرجى الانتظار بضع دقائق ثم المحاولة مجدداً.",
    en: "Too many submissions. Please wait a few minutes and try again.",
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
  issuesTab: { ur: "اجرائے کتب", ar: "إعارة الكتب", en: "Issued Books" },
  issuesPageTitle: { ur: "اجرائے کتب اور واپسی کا نظام", ar: "إدارة إعارة وإرجاع الكتب", en: "Issued Books & Returns" },
  issuesStatIssued: { ur: "جاری شدہ", ar: "المعارة حالياً", en: "Currently Issued" },
  issuesStatOverdue: { ur: "تاخیر شدہ", ar: "المتأخرة", en: "Overdue" },
  issuesStatReturned: { ur: "واپس شدہ", ar: "المُرجَعة", en: "Returned" },
  issuesFilterAll: { ur: "تمام", ar: "الكل", en: "All" },
  issuesFormTitle: { ur: "کتاب جاری کریں", ar: "إعارة كتاب", en: "Issue a Book" },
  issuesSelectBook: { ur: "کتاب منتخب کریں", ar: "اختر الكتاب", en: "Select Book" },
  issuesBookSearchPh: {
    ur: "دستیاب کتاب کا نام، مصنف یا الماری تلاش کریں…",
    ar: "ابحث باسم الكتاب المتوفر أو المؤلف أو الرف…",
    en: "Search available books by title, author, or rack…",
  },
  issuesNoAvailBooks: {
    ur: "کوئی دستیاب کتاب نہیں ملی",
    ar: "لم يتم العثور على كتب متوفرة",
    en: "No available books found",
  },
  issuesCopiesLeft: { ur: "نسخے دستیاب", ar: "نسخ متوفرة", en: "available" },
  issuesChangeBook: { ur: "تبدیل کریں", ar: "تغيير", en: "Change" },
  issuesBorrowerType: { ur: "مستعیر کی قسم", ar: "فئة المستعير", en: "Borrower Type" },
  issuesRoleStudent: { ur: "طالب علم", ar: "طالب", en: "Student" },
  issuesRoleTeacher: { ur: "استاد", ar: "أستاذ", en: "Teacher" },
  issuesRoleCustom: { ur: "دیگر / اپنی مرضی", ar: "أخرى / مخصص", en: "Other / Custom" },
  issuesCustomRoleLabel: { ur: "مستعیر کا کردار / قسم", ar: "صفة المستعير المخصصة", en: "Custom Borrower Role" },
  issuesCustomRolePh: {
    ur: "مثلاً: مہمان، ملازم، محقق",
    ar: "مثال: ضيف، موظف، باحث",
    en: "e.g. Guest, Staff, Researcher",
  },
  issuesNameStudent: { ur: "طالب علم کا نام", ar: "اسم الطالب", en: "Student Name" },
  issuesNameTeacher: { ur: "استاد کا نام", ar: "اسم الأستاذ", en: "Teacher Name" },
  issuesNameCustom: { ur: "نام", ar: "الاسم", en: "Name" },
  issuesNamePh: { ur: "مکمل نام درج کریں", ar: "أدخل الاسم الكامل", en: "Enter full name" },
  issuesDeptStudent: { ur: "درجہ (اختیاری)", ar: "الصف / المرحلة (اختياري)", en: "Class / Grade (Optional)" },
  issuesDeptStudentPh: {
    ur: "مثلاً: دورۂ حدیث، سابعہ، سادسہ",
    ar: "مثال: دورة الحديث، السنة السابعة",
    en: "e.g. Dawrah-e-Hadith, 7th Year",
  },
  issuesDeptTeacher: { ur: "شعبہ / عہدہ (اختیاری)", ar: "القسم / المنصب (اختياري)", en: "Department / Role (Optional)" },
  issuesDeptTeacherPh: {
    ur: "مثلاً: شعبہ حدیث، دار الافتاء",
    ar: "مثال: قسم الحديث، دار الإفتاء",
    en: "e.g. Hadith Dept., Darul Ifta",
  },
  issuesDeptCustom: { ur: "تفصیل / شناخت (اختیاری)", ar: "التفاصيل / الهوية (اختياري)", en: "Details / Identification (Optional)" },
  issuesDeptCustomPh: {
    ur: "مثلاً: ادارہ، شناختی حوالہ یا شہر",
    ar: "مثال: الجهة أو التعريف أو المدينة",
    en: "e.g. Institution, ID reference, or city",
  },
  issuesPhone: { ur: "فون / واٹس ایپ (اختیاری)", ar: "الهاتف / واتساب (اختياري)", en: "Phone / WhatsApp (Optional)" },
  issuesPhonePh: { ur: "+92 300 1234567", ar: "+92 300 1234567", en: "+92 300 1234567" },
  issuesIssuedDate: { ur: "تاریخِ اجراء", ar: "تاريخ الإعارة", en: "Issue Date" },
  issuesDueDate: { ur: "واپسی کی تاریخ", ar: "تاريخ الاستحقاق", en: "Due Date" },
  issuesReturnedDate: { ur: "تاریخِ واپسی", ar: "تاريخ الإرجاع", en: "Returned" },
  issuesNotes: { ur: "نوٹ (اختیاری)", ar: "ملاحظات (اختياري)", en: "Notes (Optional)" },
  issuesNotesPh: {
    ur: "کتاب کی حالت یا مختصر نوٹ…",
    ar: "حالة الكتاب أو ملاحظة مختصرة…",
    en: "Book condition or short note…",
  },
  issuesSubmitBtn: { ur: "کتاب جاری کریں", ar: "إعارة الكتاب", en: "Issue Book" },
  issuesSubmitting: { ur: "جاری ہو رہی ہے…", ar: "جارٍ تسجيل الإعارة…", en: "Issuing…" },
  issuesLedgerTitle: { ur: "اجراء و واپسی کا رجسٹر", ar: "سجل الإعارة والإرجاع", en: "Borrowing Ledger" },
  issuesSearchPh: {
    ur: "مستعیر کا نام، فون یا کتاب کا نام تلاش کریں…",
    ar: "ابحث باسم المستعير أو الهاتف أو عنوان الكتاب…",
    en: "Search by borrower name, phone, or book title…",
  },
  issuesColBook: { ur: "کتاب", ar: "الكتاب", en: "Book" },
  issuesColBorrower: { ur: "مستعیر", ar: "المستعير", en: "Borrower" },
  issuesColDates: { ur: "تواریخ", ar: "التواريخ", en: "Dates" },
  issuesColAction: { ur: "کیفیت / کارروائی", ar: "الحالة / الإجراء", en: "Status / Action" },
  issuesMarkReturned: { ur: "واپسی درج کریں", ar: "تسجيل الإرجاع", en: "Mark Returned" },
  issuesReturning: { ur: "درج ہو رہی ہے…", ar: "جارٍ التحديث…", en: "Updating…" },
  issuesOverdueBadge: { ur: "تاخیر شدہ", ar: "متأخر", en: "Overdue" },
  issuesEmpty: {
    ur: "اس فہرست میں کوئی اندراج موجود نہیں۔",
    ar: "لا توجد سجلات مطابقة لهذا التصنيف.",
    en: "No borrowing records match this filter.",
  },
  issuesUnknownBook: { ur: "کتاب کا ریکارڈ دستیاب نہیں", ar: "سجل الكتاب غير متوفر", en: "Book record unavailable" },
  issuesErrBookReq: {
    ur: "براہ کرم جاری کرنے کے لیے کوئی دستیاب کتاب منتخب کریں۔",
    ar: "يرجى اختيار كتاب متوفر للإعارة.",
    en: "Please select an available book to issue.",
  },
  issuesErrNameReq: {
    ur: "براہ کرم مستعیر کا نام درج کریں۔",
    ar: "يرجى إدخال اسم المستعير.",
    en: "Please enter the borrower's name.",
  },
  issuesErrCustomRoleReq: {
    ur: "براہ کرم مستعیر کا کردار یا قسم درج کریں۔",
    ar: "يرجى إدخال صفة المستعير المخصصة.",
    en: "Please enter the custom borrower role.",
  },
  issuesErrDates: {
    ur: "واپسی کی تاریخ، تاریخِ اجراء سے پہلے نہیں ہو سکتی۔",
    ar: "لا يمكن أن يكون تاريخ الاستحقاق قبل تاريخ الإعارة.",
    en: "Due date cannot be earlier than the issue date.",
  },
  issuesErrNoCopies: {
    ur: "معذرت، اس کتاب کا کوئی نسخہ اس وقت دستیاب نہیں ہے۔",
    ar: "عذراً، لا تتوفر أي نسخة من هذا الكتاب حالياً.",
    en: "Sorry, no copies of this book are currently available.",
  },
  issuesToastIssued: {
    ur: "کتاب کامیابی سے جاری کر دی گئی۔",
    ar: "تمت إعارة الكتاب بنجاح.",
    en: "Book issued successfully.",
  },
  issuesToastReturned: {
    ur: "کتاب کی واپسی کامیابی سے درج کر لی گئی۔",
    ar: "تم تسجيل إرجاع الكتاب بنجاح.",
    en: "Book marked as returned.",
  },
  issuesErrGeneric: {
    ur: "کارروائی مکمل نہیں ہو سکی۔ براہ کرم دوبارہ کوشش کریں۔",
    ar: "تعذر إتمام العملية. يرجى المحاولة مرة أخرى.",
    en: "Action could not be completed. Please try again.",
  },
  issuesRackLabel: { ur: "الماری", ar: "الرف", en: "Rack" },
  qrLabelsTab: { ur: "کیو آر اسٹیکرز پرنٹ کریں", ar: "طباعة ملصقات QR", en: "Print QR Labels" },
  qrStudioTitle: { ur: "کیو آر اسٹیکرز پرنٹ اسٹوڈیو", ar: "استوديو طباعة ملصقات QR", en: "QR Label Print Studio" },
  qrStudioSubtitle: {
    ur: "کتابوں اور الماریوں کے لیے A4 اسٹیکر شیٹس تیار اور پرنٹ کریں۔ ریک کے مطابق فلٹر کریں، کتابیں منتخب کریں اور اسٹیکر کا سائز چنیں۔",
    ar: "جهّز واطبع أوراق ملصقات QR بحجم A4 للكتب والرفوف. صفِّ حسب رقم الرف، واختر الكتب وحجم الملصق.",
    en: "Prepare and bulk-print A4 QR sticker sheets for books and shelves. Filter by rack, select books, and choose your label layout.",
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
    en: "Select at least one book above to preview and print your QR sticker sheet.",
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
  qrPreset2x7: { ur: "2×7 · تجویز کردہ (بہترین اسکین)", ar: "2×7 · موصى به (مسح فائق)", en: "2×7 · Recommended High-Scan" },
  qrPreset3x6: { ur: "3×6 · درمیانہ کتاب لیبل", ar: "3×6 · ملصق كتاب متوسط", en: "3×6 · Medium Book" },
  qrPreset3x7: { ur: "3×7 · مختصر کتاب لیبل", ar: "3×7 · ملصق كتاب مدمج", en: "3×7 · Compact Book" },
  downloadAndroidApk: {
    ur: "اینڈرائیڈ ایپ ڈاؤن لوڈ کریں (APK)",
    ar: "تحميل تطبيق الأندرويد (APK)",
    en: "Download Android App (APK)",
  },
  downloadAndroidApkSub: {
    ur: "Android • Direct APK Download",
    ar: "Android • Direct APK Download",
    en: "Android • Direct APK Download",
  },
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
  adminTabIssues: {
    ur: "اجرائے کتب",
    ar: "إعارة الكتب",
    en: "Issue & Return",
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
