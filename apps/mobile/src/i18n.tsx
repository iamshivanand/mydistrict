import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import * as SecureStore from "expo-secure-store";
import { UI_STRINGS, type UiLang, type UiStrings } from "@mydistrict/shared-types";

const LANG_KEY = "md_ui_lang";

interface LangContextValue {
  lang: UiLang;
  setLang: (next: UiLang) => void;
  toggleLang: () => void;
  t: UiStrings;
}

const LangContext = createContext<LangContextValue>({
  lang: "en",
  setLang: () => {},
  toggleLang: () => {},
  t: UI_STRINGS.en,
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<UiLang>("en");

  useEffect(() => {
    SecureStore.getItemAsync(LANG_KEY)
      .then((v) => {
        if (v === "hi" || v === "en") setLangState(v);
      })
      .catch(() => {});
  }, []);

  function setLang(next: UiLang) {
    setLangState(next);
    void SecureStore.setItemAsync(LANG_KEY, next).catch(() => {});
  }

  function toggleLang() {
    setLang(lang === "en" ? "hi" : "en");
  }

  return (
    <LangContext.Provider value={{ lang, setLang, toggleLang, t: UI_STRINGS[lang] }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
