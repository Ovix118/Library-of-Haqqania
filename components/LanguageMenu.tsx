"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";

const OPTIONS = [
  { code: "ur" as const, label: "اردو", hint: "Urdu", cls: "nastaliq" },
  { code: "ar" as const, label: "العربية", hint: "Arabic", cls: "arabic" },
  { code: "en" as const, label: "English", hint: "انگریزی / الإنجليزية", cls: "latin" },
];

export default function LanguageMenu() {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = OPTIONS.find((o) => o.code === lang) ?? OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | TouchEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("touchstart", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="زبان تبدیل کریں / تغيير اللغة / Change language"
        className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gold px-3 py-1.5 text-xs font-semibold text-green-900 hover:brightness-105"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" />
        </svg>
        <span className={current.code === "en" ? "latin" : current.code === "ar" ? "arabic" : ""}>{current.label}</span>
        <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
      </button>

      {open && (
        <div className="absolute top-full z-50 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-card text-ink shadow-xl ltr:right-0 rtl:left-0">
          <div className="border-b border-line bg-gold-soft/60 px-4 py-2.5 text-center">
            <div className="nastaliq text-sm font-bold text-green-900" style={{ lineHeight: lang === "ur" ? 1.9 : 1.4 }}>{t("changeLang")}</div>
            <div className="latin text-[11px] text-muted">اردو · العربية · English</div>
          </div>
          <ul role="listbox" aria-label="زبان / اللغة / Language">
            {OPTIONS.map((o) => {
              const active = o.code === lang;
              return (
                <li key={o.code} role="option" aria-selected={active}>
                  <button
                    onClick={() => { setLang(o.code); setOpen(false); }}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-gold-soft/50 ${active ? "bg-ok-soft/60" : ""}`}
                  >
                    <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${active ? "border-ok bg-ok text-white" : "border-line"}`}>
                      {active && <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3"><path d="m5 12 5 5 9-10" /></svg>}
                    </span>
                    <span className="flex flex-col">
                      <span className={`${o.cls} text-base font-semibold`} style={o.code === "ur" ? { lineHeight: 1.8 } : undefined}>{o.label}</span>
                      <span className={`text-[11px] text-muted ${o.code === "en" ? "naskh" : "latin"}`}>{o.hint}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
