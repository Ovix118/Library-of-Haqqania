"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  getKarachiDayIndex,
  updateCachedHadithAudioUrls,
  type DailyWisdomItem,
} from "@/lib/daily-wisdom";

type AudioState = "idle" | "loading" | "playing";

type Props = {
  item: DailyWisdomItem;
  onAudioUrlsResolved?: (urls: { arabic_audio_url?: string; urdu_audio_url?: string }) => void;
};

type SpeakOutcome = "ended" | "cancelled" | "error";

export default function DailyHadithAudioButton({ item, onAudioUrlsResolved }: Props) {
  const { t, lang } = useI18n();
  const [audioState, setAudioState] = useState<AudioState>("idle");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const sessionRef = useRef(0);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    statusTimerRef.current = setTimeout(() => {
      setStatusMsg(null);
      statusTimerRef.current = null;
    }, 4500);
  }, []);

  const stopPlayback = useCallback(() => {
    sessionRef.current += 1;

    if (pauseTimerRef.current) {
      clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioElRef.current) {
      const el = audioElRef.current;
      el.onended = null;
      el.onerror = null;
      el.pause();
      el.removeAttribute("src");
      el.load();
      audioElRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser cancel quirk
      }
    }
    setAudioState("idle");
  }, []);

  const itemSignature = `${item.day_slot ?? ""}|${item.arabic_text ?? ""}|${item.text.ur}`;
  useEffect(() => {
    stopPlayback();
  }, [itemSignature, stopPlayback]);

  useEffect(() => {
    return () => {
      stopPlayback();
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, [stopPlayback]);

  const waitPause = (ms: number, sessionId: number) =>
    new Promise<boolean>((resolve) => {
      if (sessionRef.current !== sessionId) {
        resolve(false);
        return;
      }
      pauseTimerRef.current = setTimeout(() => {
        pauseTimerRef.current = null;
        resolve(sessionRef.current === sessionId);
      }, ms);
    });

  const playUrl = (url: string, sessionId: number) =>
    new Promise<boolean>((resolve) => {
      if (sessionRef.current !== sessionId) {
        resolve(false);
        return;
      }
      const audio = new Audio(url);
      audio.preload = "auto";
      audioElRef.current = audio;

      const finish = (ok: boolean) => {
        audio.onended = null;
        audio.onerror = null;
        if (audioElRef.current === audio) {
          audioElRef.current = null;
        }
        resolve(ok);
      };

      audio.onended = () => finish(sessionRef.current === sessionId);
      audio.onerror = () => finish(false);

      void audio.play().catch(() => finish(false));
    });

  const getSpeechVoices = async (): Promise<SpeechSynthesisVoice[]> => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
    const synth = window.speechSynthesis;
    const immediate = synth.getVoices();
    if (immediate.length > 0) return immediate;

    return new Promise<SpeechSynthesisVoice[]>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        synth.removeEventListener("voiceschanged", done);
        resolve(synth.getVoices());
      };
      synth.addEventListener("voiceschanged", done);
      setTimeout(done, 350);
    });
  };

  const speakSegment = (
    text: string,
    langCode: "ar-SA" | "ur-PK",
    voice: SpeechSynthesisVoice | null,
    sessionId: number
  ) =>
    new Promise<SpeakOutcome>((resolve) => {
      if (
        sessionRef.current !== sessionId ||
        typeof window === "undefined" ||
        !("speechSynthesis" in window) ||
        typeof SpeechSynthesisUtterance === "undefined"
      ) {
        resolve("cancelled");
        return;
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = langCode;
      utterance.rate = langCode === "ar-SA" ? 0.9 : 0.95;
      if (voice) utterance.voice = voice;

      utterance.onend = () => {
        resolve(sessionRef.current === sessionId ? "ended" : "cancelled");
      };
      utterance.onerror = (event) => {
        if (
          sessionRef.current !== sessionId ||
          event.error === "canceled" ||
          event.error === "interrupted"
        ) {
          resolve("cancelled");
          return;
        }
        resolve("error");
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        resolve("error");
      }
    });

  const arabicText = item.arabic_text?.trim() || "";
  const urduText = item.text.ur?.trim() || item.text[lang]?.trim() || "";

  const handleToggle = async () => {
    if (audioState !== "idle") {
      stopPlayback();
      return;
    }
    if (!arabicText && !urduText) return;

    setStatusMsg(null);
    const sessionId = ++sessionRef.current;

    let arabicAudioUrl = item.arabic_audio_url;
    let urduAudioUrl = item.urdu_audio_url;

    const needsServerFetch =
      (Boolean(arabicText) && !arabicAudioUrl) || (Boolean(urduText) && !urduAudioUrl);

    if (needsServerFetch && (typeof navigator === "undefined" || navigator.onLine !== false)) {
      setAudioState("loading");
      const controller = new AbortController();
      abortRef.current = controller;
      const timeoutId = setTimeout(() => controller.abort(), 18_000);

      try {
        const res = await fetch("/api/hadith-audio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            day_slot: item.day_slot ?? getKarachiDayIndex(),
            arabic_text: arabicText,
            urdu_text: urduText,
          }),
          signal: controller.signal,
        });

        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            arabicAudioUrl?: string | null;
            urduAudioUrl?: string | null;
          };
          if (data.ok) {
            if (typeof data.arabicAudioUrl === "string" && data.arabicAudioUrl) {
              arabicAudioUrl = data.arabicAudioUrl;
            }
            if (typeof data.urduAudioUrl === "string" && data.urduAudioUrl) {
              urduAudioUrl = data.urduAudioUrl;
            }
            const cacheableAr =
              arabicAudioUrl && !arabicAudioUrl.startsWith("data:") ? arabicAudioUrl : undefined;
            const cacheableUr =
              urduAudioUrl && !urduAudioUrl.startsWith("data:") ? urduAudioUrl : undefined;
            if (cacheableAr || cacheableUr) {
              updateCachedHadithAudioUrls(
                { day_slot: item.day_slot, arabic_text: item.arabic_text },
                { arabic_audio_url: cacheableAr, urdu_audio_url: cacheableUr }
              );
              onAudioUrlsResolved?.({
                ...(cacheableAr ? { arabic_audio_url: cacheableAr } : {}),
                ...(cacheableUr ? { urdu_audio_url: cacheableUr } : {}),
              });
            }
          }
        }
      } catch {
        // Offline, aborted, or network failure -> seamlessly fall back to SpeechSynthesis
      } finally {
        clearTimeout(timeoutId);
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    }

    if (sessionRef.current !== sessionId) return;

    const speechSupported =
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof SpeechSynthesisUtterance !== "undefined";

    let voicesLoaded = false;
    let voices: SpeechSynthesisVoice[] = [];
    let arVoice: SpeechSynthesisVoice | null = null;
    let urVoice: SpeechSynthesisVoice | null = null;

    const ensureVoices = async () => {
      if (voicesLoaded) return;
      voicesLoaded = true;
      if (!speechSupported) return;
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel quirk
      }
      voices = await getSpeechVoices();
      arVoice =
        voices.find((v) => v.lang.toLowerCase() === "ar-sa") ??
        voices.find((v) => v.lang.toLowerCase().startsWith("ar")) ??
        null;
      urVoice =
        voices.find((v) => v.lang.toLowerCase() === "ur-pk") ??
        voices.find((v) => v.lang.toLowerCase().startsWith("ur")) ??
        null;
    };

    if (!arabicAudioUrl && !urduAudioUrl && !speechSupported) {
      showStatus(t("hadithAudioUnavailable"));
      setAudioState("idle");
      return;
    }

    setAudioState("playing");

    // 1. Arabic segment (ar-SA)
    let arabicPlayed = false;
    if (arabicText) {
      if (arabicAudioUrl) {
        arabicPlayed = await playUrl(arabicAudioUrl, sessionId);
        if (sessionRef.current !== sessionId) return;
      }

      if (!arabicPlayed && speechSupported) {
        await ensureVoices();
        if (sessionRef.current !== sessionId) return;
        const outcome = await speakSegment(arabicText, "ar-SA", arVoice, sessionId);
        if (outcome === "cancelled" || sessionRef.current !== sessionId) return;
        arabicPlayed = outcome === "ended";
      }
    }

    // 2. 400ms natural pause before Urdu translation
    if (arabicText && urduText) {
      const stillActive = await waitPause(400, sessionId);
      if (!stillActive) return;
    }

    // 3. Urdu translation segment (ur-PK)
    if (urduText) {
      let urduPlayed = false;
      if (urduAudioUrl) {
        urduPlayed = await playUrl(urduAudioUrl, sessionId);
        if (sessionRef.current !== sessionId) return;
      }

      if (!urduPlayed) {
        if (!speechSupported) {
          if (!arabicPlayed) {
            showStatus(t("hadithAudioUnavailable"));
          } else {
            showStatus(t("hadithAudioNoUrduVoice"));
          }
        } else {
          await ensureVoices();
          if (sessionRef.current !== sessionId) return;

          const missingUrduVoice = voices.length > 0 && !urVoice;
          if (missingUrduVoice) {
            showStatus(t("hadithAudioNoUrduVoice"));
          } else {
            const outcome = await speakSegment(urduText, "ur-PK", urVoice, sessionId);
            if (outcome === "cancelled" || sessionRef.current !== sessionId) return;
            if (outcome === "error") {
              showStatus(t("hadithAudioNoUrduVoice"));
            }
          }
        }
      }
    }

    if (sessionRef.current === sessionId) {
      setAudioState("idle");
    }
  };

  const isActive = audioState !== "idle";

  return (
    <>
      <button
        type="button"
        onClick={() => void handleToggle()}
        disabled={!arabicText && !urduText}
        aria-label={isActive ? t("hadithAudioStop") : t("hadithAudioPlay")}
        title={
          audioState === "loading"
            ? t("hadithAudioLoading")
            : isActive
              ? t("hadithAudioStop")
              : t("hadithAudioPlay")
        }
        aria-pressed={isActive}
        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition focus:outline-none focus:ring-1 focus:ring-amber-200/45 disabled:opacity-40 ${
          isActive
            ? "bg-amber-200/20 text-amber-200"
            : "bg-white/5 text-amber-200/80 hover:bg-white/15 hover:text-amber-100"
        }`}
      >
        {audioState === "loading" ? (
          <svg className="h-3 w-3 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="9"
              stroke="currentColor"
              strokeWidth="2.5"
            />
            <path
              className="opacity-85"
              fill="currentColor"
              d="M12 3a9 9 0 0 1 9 9h-2.5A6.5 6.5 0 0 0 12 5.5V3z"
            />
          </svg>
        ) : audioState === "playing" ? (
          <svg className="h-2.5 w-2.5" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <rect x="3.5" y="3.5" width="9" height="9" rx="1.5" />
          </svg>
        ) : (
          <svg
            className="h-3 w-3 translate-x-[0.5px]"
            viewBox="0 0 16 16"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M4.5 3.1a.6.6 0 0 1 .9-.52l7.8 4.9a.6.6 0 0 1 0 1.04l-7.8 4.9a.6.6 0 0 1-.9-.52V3.1z" />
          </svg>
        )}
      </button>

      {statusMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 truncate rounded-lg border border-amber-200/20 bg-[#062519]/95 px-3.5 py-2 text-xs text-amber-100 shadow-lg backdrop-blur-sm"
        >
          {statusMsg}
        </div>
      )}
    </>
  );
}
