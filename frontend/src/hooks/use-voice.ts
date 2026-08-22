"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { LANGUAGES } from "@/lib/i18n";

/* ------------------------- Minimal typings ------------------------- */

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: { length: number; [index: number]: SpeechRecognitionResultLike };
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  }
}

export function speechLangCode(lang: string): string {
  return LANGUAGES.find((l) => l.code === lang)?.speechCode ?? "en-IN";
}

/* ------------------------------ Hook ------------------------------ */

interface UseVoiceOptions {
  lang?: string; // language code, e.g. "hi"
  onResult?: (transcript: string, isFinal: boolean) => void;
  onFinal?: (transcript: string) => void;
  onUnsupported?: () => void;
}

export function useVoice({
  lang = "en",
  onResult,
  onFinal,
  onUnsupported,
}: UseVoiceOptions = {}) {
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalRef = useRef("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsSupported(Boolean(window.SpeechRecognition ?? window.webkitSpeechRecognition));
    }
  }, []);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    if (typeof window === "undefined") return;
    const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Ctor) {
      onUnsupported?.();
      return;
    }
    try {
      recognitionRef.current?.abort();
    } catch {
      /* ignore */
    }
    const recognition = new Ctor();
    recognition.lang = speechLangCode(lang);
    recognition.continuous = false;
    recognition.interimResults = true;
    finalRef.current = "";

    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) {
          finalRef.current += result[0].transcript;
        } else {
          interim += result[0].transcript;
        }
      }
      if (finalRef.current || interim) {
        onResult?.(finalRef.current || interim, Boolean(finalRef.current));
      }
    };
    recognition.onend = () => {
      setIsListening(false);
      if (finalRef.current) onFinal?.(finalRef.current.trim());
    };
    recognition.onerror = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  }, [lang, onResult, onFinal, onUnsupported]);

  /* ------------------------------ TTS ------------------------------ */

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    (text: string, speakLang: string = lang) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window) || !text) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const target = speechLangCode(speakLang).toLowerCase();
      const voices = window.speechSynthesis.getVoices();
      // pick a voice matching the language prefix (e.g. "hi" for "hi-IN")
      const prefix = target.split("-")[0];
      const voice =
        voices.find((v) => v.lang.toLowerCase() === target) ??
        voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ??
        voices.find((v) => v.lang.toLowerCase().startsWith("en-in"));
      if (voice) utterance.voice = voice;
      utterance.lang = target;
      utterance.rate = 0.98;
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    },
    [lang]
  );

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    isListening,
    isSupported,
    isSpeaking,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  };
}
