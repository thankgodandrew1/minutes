/**
 * Menu and page-title translations. Records, names and anything people write stay exactly as written.
 * English is the source; a missing translation falls back to it, so a partial language still works.
 * The Yoruba, Igbo and Hausa wording should be checked by native speakers before it is offered widely.
 */
export const LANGUAGES = {
  en: { label: 'English', html: 'en' },
  fr: { label: 'Français', html: 'fr' },
  yo: { label: 'Yorùbá', html: 'yo' },
  ig: { label: 'Igbo', html: 'ig' },
  ha: { label: 'Hausa', html: 'ha' },
} as const;
export type Language = keyof typeof LANGUAGES;
export const LANGUAGE_IDS = Object.keys(LANGUAGES) as Language[];
export const isLanguage = (value: unknown): value is Language => LANGUAGE_IDS.includes(value as Language);

type Key =
  | `view.${
      | 'overview' | 'records' | 'drafts' | 'approvals' | 'branches' | 'subspaces' | 'members' | 'actions' | 'goals' | 'archive'
      | 'memories' | 'quotes' | 'favorites' | 'briefing' | 'votes' | 'agenda' | 'activity' | 'insights' | 'notifications'
      | 'profile' | 'settings'}`
  | `group.${'records' | 'decisions' | 'foresight' | 'keepsakes' | 'manage'}`
  | 'ui.search' | 'ui.newRecord' | 'ui.quickGuide' | 'ui.workspace' | 'ui.overviewTitle' | 'ui.across';

const STRINGS: Record<Exclude<Language, 'en'>, Partial<Record<Key, string>>> = {
  fr: {
    'view.overview': 'Aperçu',
    'view.records': 'Tous les comptes rendus',
    'view.drafts': 'Mes brouillons',
    'view.approvals': 'Approbations',
    'view.branches': 'Antennes',
    'view.subspaces': 'Sous-espaces',
    'view.members': 'Membres',
    'view.actions': 'Actions à mener',
    'view.goals': 'Objectifs',
    'view.archive': 'Archives',
    'view.memories': 'Souvenirs',
    'view.quotes': 'Citations',
    'view.favorites': 'Favoris',
    'view.briefing': 'Votre synthèse',
    'view.votes': 'Votes',
    'view.agenda': 'Ordre du jour',
    'view.activity': "Journal d'activité",
    'view.insights': 'Indicateurs',
    'view.notifications': 'Notifications',
    'view.profile': 'Votre profil',
    'view.settings': "Paramètres de l'espace",
    'group.records': 'Comptes rendus',
    'group.decisions': 'Décisions',
    'group.foresight': 'Prospective',
    'group.keepsakes': 'Souvenirs',
    'group.manage': 'Gestion',
    'ui.search': 'Rechercher',
    'ui.newRecord': 'Nouveau compte rendu',
    'ui.quickGuide': 'Guide rapide',
    'ui.workspace': 'Espace',
    'ui.overviewTitle': 'Un peu de clarté. Une trace durable.',
    'ui.across': 'Dans tous vos espaces',
  },
  yo: {
    'view.overview': 'Àkópọ̀',
    'view.records': 'Gbogbo àkọsílẹ̀',
    'view.drafts': 'Àkọsílẹ̀ mi tí kò tíì parí',
    'view.approvals': 'Ìfọwọ́sí',
    'view.branches': 'Àwọn ẹ̀ka',
    'view.subspaces': 'Àwọn ẹ̀ka kékeré',
    'view.members': 'Àwọn ọmọ ẹgbẹ́',
    'view.actions': 'Iṣẹ́ tí a yàn',
    'view.goals': 'Àwọn àfojúsùn',
    'view.archive': 'Ibi ìpamọ́',
    'view.memories': 'Àwọn ìrántí',
    'view.quotes': 'Ọ̀rọ̀ ìwúrí',
    'view.favorites': 'Àwọn àyànfẹ́',
    'view.briefing': 'Àkótán rẹ',
    'view.votes': 'Ìdìbò',
    'view.agenda': 'Ètò ìpàdé',
    'view.activity': 'Àkọsílẹ̀ ìṣe',
    'view.insights': 'Òye',
    'view.notifications': 'Ìfitónilétí',
    'view.profile': 'Nípa rẹ',
    'view.settings': 'Ètò ibi iṣẹ́',
    'group.records': 'Àkọsílẹ̀',
    'group.decisions': 'Ìpinnu',
    'group.keepsakes': 'Ìrántí',
    'group.manage': 'Ìṣàkóso',
    'ui.search': 'Ṣàwárí',
    'ui.newRecord': 'Àkọsílẹ̀ tuntun',
    'ui.quickGuide': 'Ìtọ́sọ́nà kíákíá',
    'ui.across': 'Ní gbogbo ibi iṣẹ́ rẹ',
  },
  ig: {
    'view.overview': 'Nchịkọta',
    'view.records': 'Ndekọ niile',
    'view.drafts': 'Ndekọ m na-ede',
    'view.approvals': 'Nkwado',
    'view.branches': 'Alaka',
    'view.members': 'Ndị otu',
    'view.actions': 'Ọrụ e kenyere',
    'view.goals': 'Ebumnuche',
    'view.archive': 'Ebe nchekwa',
    'view.memories': 'Ncheta',
    'view.quotes': 'Okwu agbamume',
    'view.favorites': 'Ndị m họọrọ',
    'view.briefing': 'Nchịkọta gị',
    'view.votes': 'Ntuli aka',
    'view.agenda': 'Usoro nzukọ',
    'view.activity': 'Ndekọ omume',
    'view.insights': 'Nghọta',
    'view.notifications': 'Ọkwa',
    'view.profile': 'Profaịlụ gị',
    'view.settings': 'Ntọala',
    'group.records': 'Ndekọ',
    'group.decisions': 'Mkpebi',
    'group.keepsakes': 'Ncheta',
    'group.manage': 'Njikwa',
    'ui.search': 'Chọọ',
    'ui.newRecord': 'Ndekọ ọhụrụ',
    'ui.quickGuide': 'Ntụziaka ngwa ngwa',
    'ui.across': 'N’ebe ọrụ gị niile',
  },
  ha: {
    'view.overview': 'Taƙaitawa',
    'view.records': 'Duk bayanan taro',
    'view.drafts': 'Daftarina',
    'view.approvals': 'Amincewa',
    'view.branches': 'Rassa',
    'view.members': 'Membobi',
    'view.actions': 'Ayyukan da aka bayar',
    'view.goals': 'Manufofi',
    'view.archive': 'Ma’ajiya',
    'view.memories': 'Abubuwan tunawa',
    'view.quotes': 'Kalmomin ƙarfafawa',
    'view.favorites': 'Waɗanda na fi so',
    'view.briefing': 'Taƙaitawarka',
    'view.votes': 'Ƙuri’u',
    'view.agenda': 'Ajandar taro',
    'view.activity': 'Rajistar ayyuka',
    'view.insights': 'Fahimta',
    'view.notifications': 'Sanarwa',
    'view.profile': 'Bayananka',
    'view.settings': 'Saituna',
    'group.records': 'Bayanan taro',
    'group.decisions': 'Shawarwari',
    'group.keepsakes': 'Abubuwan tunawa',
    'group.manage': 'Gudanarwa',
    'ui.search': 'Nema',
    'ui.newRecord': 'Sabon bayani',
    'ui.quickGuide': 'Jagora a taƙaice',
    'ui.across': 'A duk wuraren aikinka',
  },
};

/** The translated text for a key, or the English fallback when there is none. */
export function translate(language: Language, key: string, fallback: string) {
  if (language === 'en') return fallback;
  return STRINGS[language]?.[key as Key] || fallback;
}
