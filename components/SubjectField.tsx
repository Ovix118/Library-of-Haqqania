"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase, SUBJECTS } from "@/lib/supabase";
import { useI18n, Key } from "@/lib/i18n";

const CUSTOM_SENTINEL = "__custom__";

type SubjectFieldProps = {
  labelKey: Key;
  value: string | null;
  onChange: (value: string | null) => void;
  inputClassName?: string;
  labelClassName?: string;
  idPrefix?: string;
};

export default function SubjectField({
  labelKey,
  value,
  onChange,
  inputClassName = "mt-1 w-full rounded-lg border border-line bg-white px-3 py-2.5",
  labelClassName = "block text-sm",
  idPrefix = "book-subject",
}: SubjectFieldProps) {
  const { t, sub } = useI18n();
  const [dbSubjects, setDbSubjects] = useState<string[]>([]);
  const [customMode, setCustomMode] = useState(false);
  const customInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await supabase.rpc("library_stats");
      if (!active) return;
      const raw = (data as { subjects?: Record<string, number> } | null)?.subjects ?? {};
      const fromStats = Object.keys(raw)
        .map((s) => s.trim())
        .filter((s) => Boolean(s) && s.toLowerCase() !== "null");
      if (fromStats.length > 0) {
        setDbSubjects(fromStats);
        return;
      }
      const { data: rows } = await supabase
        .from("books")
        .select("subject")
        .not("subject", "is", null)
        .limit(1000);
      if (!active || !rows) return;
      const distinct = Array.from(
        new Set(
          rows
            .map((r: { subject: string | null }) => (r.subject ?? "").trim())
            .filter((s) => Boolean(s) && s.toLowerCase() !== "null")
        )
      );
      if (distinct.length > 0) setDbSubjects(distinct);
    })();
    return () => {
      active = false;
    };
  }, []);

  const options = useMemo(() => {
    const seen = new Set<string>(SUBJECTS);
    const extras: string[] = [];
    for (const s of dbSubjects) {
      if (!seen.has(s)) {
        seen.add(s);
        extras.push(s);
      }
    }
    return [...SUBJECTS, ...extras];
  }, [dbSubjects]);

  const currentVal = value ?? "";
  const trimmedVal = currentVal.trim();
  const isKnownOption = trimmedVal !== "" && options.includes(trimmedVal);
  const isCustomActive = customMode || (trimmedVal !== "" && !isKnownOption);

  const selectValue = isCustomActive ? CUSTOM_SENTINEL : trimmedVal;

  const handleSelectChange = (next: string) => {
    if (next === CUSTOM_SENTINEL) {
      setCustomMode(true);
      if (isKnownOption) {
        onChange("");
      }
      setTimeout(() => customInputRef.current?.focus(), 0);
      return;
    }
    setCustomMode(false);
    onChange(next || null);
  };

  return (
    <div className={labelClassName}>
      <label htmlFor={idPrefix} className="block">
        {t(labelKey)}
        <select
          id={idPrefix}
          name={idPrefix}
          value={selectValue}
          onChange={(e) => handleSelectChange(e.target.value)}
          className={inputClassName}
        >
          <option value="">{t("notSet")}</option>
          {options.map((s) => (
            <option key={s} value={s}>
              {sub(s)}
            </option>
          ))}
          <option value={CUSTOM_SENTINEL}>{t("customSubjectOption")}</option>
        </select>
      </label>

      {isCustomActive && (
        <input
          id={`${idPrefix}-custom`}
          name={`${idPrefix}-custom`}
          ref={customInputRef}
          type="text"
          dir="auto"
          aria-label={t("customSubjectInputLabel")}
          value={currentVal}
          placeholder={t("customSubjectPh")}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputClassName} mt-2 placeholder:text-muted/70`}
        />
      )}
    </div>
  );
}
