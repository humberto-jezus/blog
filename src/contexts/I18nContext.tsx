import React, { createContext, useContext, useState, useEffect } from 'react';
import { translations } from '../translations';

type Language = 'pt' | 'en';

interface I18nContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (path: string) => string;
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('language');
    if (saved === 'pt' || saved === 'en') return saved;
    const browserLang = (navigator.language || (navigator.languages && navigator.languages[0]) || 'en').toLowerCase();
    return browserLang.startsWith('pt') ? 'pt' : 'en';
  });

  const setLanguage = (lang: Language) => {
    if (lang === language) return;
    document.body.style.transition = 'opacity 0.25s ease, filter 0.25s ease';
    document.body.style.opacity = '0.55';
    document.body.style.filter = 'blur(2px)';
    setLanguageState(lang);
    setTimeout(() => {
      document.body.style.opacity = '1';
      document.body.style.filter = 'none';
    }, 280);
  };

  useEffect(() => {
    localStorage.setItem('language', language);
    document.documentElement.lang = language;
  }, [language]);

  const t = (path: string): string => {
    const keys = path.split('.');
    let current: any = translations[language];
    for (const key of keys) {
      if (current[key] === undefined) {
        console.warn(`Translation missing for key: ${path}`);
        return path;
      }
      current = current[key];
    }
    return current;
  };

  return (
    <I18nContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export const useI18n = () => {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used within an I18nProvider');
  return context;
};
