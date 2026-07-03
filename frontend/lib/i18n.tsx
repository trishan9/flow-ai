'use client'

// Lightweight app-wide i18n. English + Nepali. The active language is a client
// preference (persisted to localStorage for instant load) and mirrors the user's
// saved `preferences.locale`. Use `const { t } = useI18n()` and `t('nav.home')`.
//
// Coverage grows key-by-key: any missing key falls back to English, then to the
// key itself, so adding a screen's strings is incremental and never crashes.

import React from 'react'

export type Lang = 'en' | 'ne'

/** Map a stored locale string (e.g. "ne-NP", "en-US") to a supported language. */
export function localeToLang(locale?: string | null): Lang {
  return locale && locale.toLowerCase().startsWith('ne') ? 'ne' : 'en'
}

type Dict = Record<string, string>

const en: Dict = {
  // Sidebar sections
  'section.workspace': 'Workspace',
  'section.aiTools': 'AI Tools',
  'section.settings': 'Settings',
  // Sidebar nav
  'nav.home': 'Home',
  'nav.chat': 'Chat',
  'nav.inbox': 'Inbox',
  'nav.meetings': 'Meetings',
  'nav.calendar': 'Calendar',
  'nav.tasks': 'Tasks',
  'nav.decisions': 'Decisions',
  'nav.files': 'Files',
  'nav.members': 'Members',
  'nav.crm': 'CRM',
  'nav.invoicing': 'Invoicing',
  'nav.timesheet': 'Timesheet',
  'nav.email': 'Email',
  'nav.docs': 'Docs',
  'nav.aiCode': 'AI Code',
  'nav.automation': 'Automation',
  'nav.aiContent': 'AI Content',
  'nav.aiDesign': 'AI Design',
  'nav.github': 'GitHub',
  'nav.integrations': 'Integrations',
  'nav.analytics': 'Analytics',
  'nav.billing': 'Billing',
  'nav.settings': 'Settings',
  // Sidebar misc
  'sidebar.allProjects': 'All projects',
  'sidebar.noWorkspace': 'No workspace',
  'sidebar.collapse': 'Collapse sidebar',
  'sidebar.expand': 'Expand sidebar',
  // Topbar
  'topbar.searchAsk': 'Search or ask AI…',
  'topbar.newTask': 'New task',
  'topbar.notifications': 'Notifications',
  'topbar.help': 'Help',
  'greeting.morning': 'Good morning',
  'greeting.afternoon': 'Good afternoon',
  'greeting.evening': 'Good evening',
  // Settings sections
  'settings.title': 'Settings',
  'settings.workspace': 'Workspace',
  'settings.members': 'Members',
  'settings.roles': 'Roles & permissions',
  'settings.integrations': 'Integrations',
  'settings.ai': 'AI preferences',
  'settings.security': 'Security',
  'settings.notifications': 'Notifications',
  'settings.billing': 'Plans & billing',
  // Profile
  'profile.tab.profile': 'Profile',
  'profile.tab.security': 'Security',
  'profile.personalInfo': 'Personal information',
  'profile.fullName': 'Full name',
  'profile.email': 'Email',
  'profile.jobTitle': 'Job title',
  'profile.location': 'Location',
  'profile.bio': 'Bio',
  'profile.languageRegion': 'Language & region',
  'profile.timezone': 'Timezone',
  'profile.language': 'Language',
  'profile.region': 'Region',
  'profile.yourWork': 'Your work',
  'profile.openTasks': 'Open tasks',
  'profile.completed': 'Completed',
  'profile.connectedAccounts': 'Connected accounts',
  'profile.changePassword': 'Change password',
  'profile.devices': 'Signed-in devices',
  'profile.addCover': 'Add cover',
  'profile.changeCover': 'Change cover',
  'profile.roles': 'Roles',
  'profile.manageRoles': 'Manage roles',
  'profile.message': 'Message',
  'profile.joined': 'Joined',
  'profile.couldNotLoad': 'Could not load this profile.',
  // Common
  'common.save': 'Save',
  'common.saveChanges': 'Save changes',
  'common.saving': 'Saving…',
  'common.cancel': 'Cancel',
  'common.search': 'Search',
}

const ne: Dict = {
  // Sidebar sections
  'section.workspace': 'कार्यक्षेत्र',
  'section.aiTools': 'एआई उपकरणहरू',
  'section.settings': 'सेटिङहरू',
  // Sidebar nav
  'nav.home': 'गृह',
  'nav.chat': 'कुराकानी',
  'nav.inbox': 'इनबक्स',
  'nav.meetings': 'बैठकहरू',
  'nav.calendar': 'पात्रो',
  'nav.tasks': 'कार्यहरू',
  'nav.decisions': 'निर्णयहरू',
  'nav.files': 'फाइलहरू',
  'nav.members': 'सदस्यहरू',
  'nav.crm': 'सीआरएम',
  'nav.invoicing': 'इनभ्वाइसिङ',
  'nav.timesheet': 'टाइमसिट',
  'nav.email': 'इमेल',
  'nav.docs': 'कागजातहरू',
  'nav.aiCode': 'एआई कोड',
  'nav.automation': 'स्वचालन',
  'nav.aiContent': 'एआई सामग्री',
  'nav.aiDesign': 'एआई डिजाइन',
  'nav.github': 'गिटहब',
  'nav.integrations': 'एकीकरणहरू',
  'nav.analytics': 'विश्लेषण',
  'nav.billing': 'बिलिङ',
  'nav.settings': 'सेटिङहरू',
  // Sidebar misc
  'sidebar.allProjects': 'सबै प्रोजेक्टहरू',
  'sidebar.noWorkspace': 'कुनै कार्यक्षेत्र छैन',
  'sidebar.collapse': 'साइडबार खुम्च्याउनुहोस्',
  'sidebar.expand': 'साइडबार फैलाउनुहोस्',
  // Topbar
  'topbar.searchAsk': 'खोज्नुहोस् वा एआईलाई सोध्नुहोस्…',
  'topbar.newTask': 'नयाँ कार्य',
  'topbar.notifications': 'सूचनाहरू',
  'topbar.help': 'सहायता',
  'greeting.morning': 'शुभ प्रभात',
  'greeting.afternoon': 'शुभ दिन',
  'greeting.evening': 'शुभ सन्ध्या',
  // Settings sections
  'settings.title': 'सेटिङहरू',
  'settings.workspace': 'कार्यक्षेत्र',
  'settings.members': 'सदस्यहरू',
  'settings.roles': 'भूमिका र अनुमति',
  'settings.integrations': 'एकीकरणहरू',
  'settings.ai': 'एआई प्राथमिकता',
  'settings.security': 'सुरक्षा',
  'settings.notifications': 'सूचनाहरू',
  'settings.billing': 'योजना र बिलिङ',
  // Profile
  'profile.tab.profile': 'प्रोफाइल',
  'profile.tab.security': 'सुरक्षा',
  'profile.personalInfo': 'व्यक्तिगत जानकारी',
  'profile.fullName': 'पूरा नाम',
  'profile.email': 'इमेल',
  'profile.jobTitle': 'पद',
  'profile.location': 'स्थान',
  'profile.bio': 'परिचय',
  'profile.languageRegion': 'भाषा र क्षेत्र',
  'profile.timezone': 'समय क्षेत्र',
  'profile.language': 'भाषा',
  'profile.region': 'क्षेत्र',
  'profile.yourWork': 'तपाईंको काम',
  'profile.openTasks': 'खुला कार्यहरू',
  'profile.completed': 'सम्पन्न',
  'profile.connectedAccounts': 'जडान गरिएका खाताहरू',
  'profile.changePassword': 'पासवर्ड परिवर्तन गर्नुहोस्',
  'profile.devices': 'साइन-इन उपकरणहरू',
  'profile.addCover': 'कभर थप्नुहोस्',
  'profile.changeCover': 'कभर परिवर्तन गर्नुहोस्',
  'profile.roles': 'भूमिकाहरू',
  'profile.manageRoles': 'भूमिका व्यवस्थापन',
  'profile.message': 'सन्देश पठाउनुहोस्',
  'profile.joined': 'सामेल भएको',
  'profile.couldNotLoad': 'यो प्रोफाइल लोड गर्न सकिएन।',
  // Common
  'common.save': 'सेभ गर्नुहोस्',
  'common.saveChanges': 'परिवर्तनहरू सेभ गर्नुहोस्',
  'common.saving': 'सेभ हुँदैछ…',
  'common.cancel': 'रद्द गर्नुहोस्',
  'common.search': 'खोज्नुहोस्',
}

const DICTS: Record<Lang, Dict> = { en, ne }
const STORAGE_KEY = 'flowai:lang'

type I18nValue = {
  lang: Lang
  setLang: (input: Lang | string) => void
  t: (key: string, fallback?: string) => string
}

const I18nContext = React.createContext<I18nValue | null>(null)

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = React.useState<Lang>('en')

  // Hydrate from localStorage after mount (avoids an SSR mismatch).
  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (saved === 'en' || saved === 'ne') setLangState(saved)
    } catch { /* ignore */ }
  }, [])

  const setLang = React.useCallback((input: Lang | string) => {
    const next: Lang = input === 'en' || input === 'ne' ? input : localeToLang(input)
    setLangState(next)
    try { window.localStorage.setItem(STORAGE_KEY, next) } catch { /* ignore */ }
    if (typeof document !== 'undefined') document.documentElement.lang = next
  }, [])

  const t = React.useCallback((key: string, fallback?: string) => {
    return DICTS[lang][key] ?? en[key] ?? fallback ?? key
  }, [lang])

  const value = React.useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const ctx = React.useContext(I18nContext)
  // Safe default so components never crash if rendered outside the provider.
  if (!ctx) return { lang: 'en', setLang: () => {}, t: (k, f) => en[k] ?? f ?? k }
  return ctx
}
