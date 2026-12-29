/**
 * Translations for the UI chrome `ModelPicker` and `AskExternallyButton`
 * render — labels, buttons, hints, aria-labels. Provider names (e.g.
 * "Google Gemini") come from `modeldispatcher-browser-agent`'s registry and
 * stay in English in every locale, the same way the ai-glossary page keeps
 * "Gemini"/"GPT"/"Claude" untranslated: they're product names, not UI copy.
 */

export type Locale = "en" | "fr" | "he";

export const RTL_LOCALES: readonly Locale[] = ["he"];

export interface ModelPickerStrings {
  intro: string;
  /** The steps number themselves: this one opens with "1.", the next two get theirs beside each provider. */
  chooseStep: string;
  openSiteStep: string;
  pasteStep: string;
  installStep: string;
  addressStep: string;
  freeKeyBadge: string;
  noKeyBadge: string;
  incompleteKey: string;
  save: string;
  cancel: string;
  savedHeading: string;
  firstBadge: string;
  backupBadge: string;
  missingKeyBadge: string;
  makeFirst: string;
  makeFirstLabel: (providerName: string) => string;
  fallbackHint: string;
  details: string;
  localDetails: string;
  modelLabel: string;
  urlLabel: (providerName: string) => string;
  apiKeyLabel: (providerName: string, count: number) => string;
  addKey: string;
  removeKey: string;
  removeProviderLabel: (providerName: string) => string;
  removeKeyLabel: (providerName: string, maskedKey: string) => string;
  addProviderButton: string;
  favoriteWithoutKey: string;
  favoriteSummary: (chatName: string) => string;
  favoriteGroupAriaLabel: string;
  favoriteNone: string;
  favoriteHint: string;
  glossaryLinkText: string;
}

export interface AskExternallyStrings {
  askButton: (providerName: string) => string;
  openedPrefix: (providerName: string) => string;
  openedWithQuestion: string;
  copiedToClipboard: string;
}

export interface NoProviderStrings {
  lead: string;
  openSettings: string;
  noFavoriteHint: string;
  orDivider: string;
}

export interface ConversationIntroStrings {
  text: string;
}

export interface Strings {
  picker: ModelPickerStrings;
  askExternally: AskExternallyStrings;
  noProvider: NoProviderStrings;
  conversationIntro: ConversationIntroStrings;
}

export const STRINGS: Record<Locale, Strings> = {
  en: {
    picker: {
      intro: "To turn the AI on you need a key: a personal code that an AI provider gives you.",
      chooseStep: "1. Choose a provider, one or more",
      openSiteStep: "Open the site and create a key",
      pasteStep: "Paste it here",
      installStep: "Install Ollama on this computer",
      addressStep: "Its address",
      freeKeyBadge: "free key",
      noKeyBadge: "no key, computer only",
      incompleteKey: "This doesn't look like a whole key. Copy all of it from the provider's site, or untick the provider.",
      save: "Save",
      cancel: "Cancel",
      savedHeading: "Your AI providers",
      firstBadge: "first",
      backupBadge: "backup",
      missingKeyBadge: "key missing",
      makeFirst: "Make it first",
      makeFirstLabel: (name) => `Make ${name} the first one`,
      fallbackHint: "If the first one is busy or fails, a backup takes over by itself.",
      details: "Model and extra keys",
      localDetails: "Model and address",
      modelLabel: "Model",
      urlLabel: (name) => `${name} URL`,
      apiKeyLabel: (name, count) => `${name} API key${count > 1 ? "s" : ""}`,
      addKey: "Add",
      removeKey: "Remove",
      removeProviderLabel: (name) => `Remove ${name}`,
      removeKeyLabel: (name, key) => `Remove the ${name} key ${key}`,
      addProviderButton: "+ Add a provider",
      favoriteWithoutKey: "No key? Use a free AI chat",
      favoriteSummary: (name) => `Favorite free chat: ${name}`,
      favoriteGroupAriaLabel: "Favorite free AI app",
      favoriteNone: "None",
      favoriteHint: "Just a saved preference. Picking one here never opens anything.",
      glossaryLinkText: "New to AI agents? What's a prompt, model, or API key?",
    },
    askExternally: {
      askButton: (name) => `Ask ${name}`,
      openedPrefix: (name) => `Opened ${name}`,
      openedWithQuestion: " with your question filled in",
      copiedToClipboard: " — also copied to your clipboard.",
    },
    noProvider: {
      lead: "You haven't set up an AI provider yet.",
      openSettings: "Open AI settings",
      noFavoriteHint: "Or save a favorite free AI app in Settings to skip API keys entirely.",
      orDivider: "or",
    },
    conversationIntro: {
      text: "You're chatting with AI — replies can be wrong, so double-check anything important.",
    },
  },
  fr: {
    picker: {
      intro: "Pour activer l'IA, il faut une clé : un code personnel fourni par un service d'IA.",
      chooseStep: "1. Choisissez un ou plusieurs fournisseurs",
      openSiteStep: "Ouvrez le site et créez une clé",
      pasteStep: "Collez-la ici",
      installStep: "Installez Ollama sur cet ordinateur",
      addressStep: "Son adresse",
      freeKeyBadge: "clé gratuite",
      noKeyBadge: "sans clé, sur ordinateur",
      incompleteKey:
        "Cela ne ressemble pas à une clé entière. Copiez-la en entier depuis le site du fournisseur, ou décochez-le.",
      save: "Enregistrer",
      cancel: "Annuler",
      savedHeading: "Vos fournisseurs d'IA",
      firstBadge: "premier",
      backupBadge: "secours",
      missingKeyBadge: "clé manquante",
      makeFirst: "Mettre en premier",
      makeFirstLabel: (name) => `Mettre ${name} en premier`,
      fallbackHint: "Si le premier est saturé ou échoue, un autre prend le relais automatiquement.",
      details: "Modèle et clés supplémentaires",
      localDetails: "Modèle et adresse",
      modelLabel: "Modèle",
      urlLabel: (name) => `URL ${name}`,
      apiKeyLabel: (name, count) => `Clé${count > 1 ? "s" : ""} API ${name}`,
      addKey: "Ajouter",
      removeKey: "Supprimer",
      removeProviderLabel: (name) => `Supprimer ${name}`,
      removeKeyLabel: (name, key) => `Supprimer la clé ${name} ${key}`,
      addProviderButton: "+ Ajouter un fournisseur",
      favoriteWithoutKey: "Pas de clé ? Utilisez un chat IA gratuit",
      favoriteSummary: (name) => `Chat gratuit favori : ${name}`,
      favoriteGroupAriaLabel: "Application IA gratuite favorite",
      favoriteNone: "Aucune",
      favoriteHint: "Juste une préférence enregistrée. En choisir une ici n'ouvre jamais rien.",
      glossaryLinkText: "Nouveau dans les agents IA ? Qu'est-ce qu'un prompt, un modèle ou une clé API ?",
    },
    askExternally: {
      askButton: (name) => `Demander à ${name}`,
      openedPrefix: (name) => `${name} ouvert`,
      openedWithQuestion: " avec votre question déjà remplie",
      copiedToClipboard: " — également copiée dans le presse-papiers.",
    },
    noProvider: {
      lead: "Vous n'avez pas encore configuré de fournisseur IA.",
      openSettings: "Ouvrir les réglages IA",
      noFavoriteHint:
        "Ou enregistrez une application IA gratuite favorite dans les réglages pour éviter les clés API.",
      orDivider: "ou",
    },
    conversationIntro: {
      text: "Vous discutez avec une IA — les réponses peuvent être fausses, vérifiez tout ce qui compte.",
    },
  },
  he: {
    picker: {
      intro: "כדי להפעיל את ה-AI צריך מפתח: קוד אישי ששירות AI נותן לך.",
      chooseStep: "1. בוחרים שירות, אחד או כמה",
      openSiteStep: "פותחים את האתר ויוצרים מפתח",
      pasteStep: "מדביקים אותו כאן",
      installStep: "מתקינים את Ollama במחשב הזה",
      addressStep: "הכתובת שלו",
      freeKeyBadge: "יש חינם",
      noKeyBadge: "בלי מפתח, רק במחשב",
      incompleteKey: "זה לא נראה כמו מפתח שלם. מעתיקים את כולו מהאתר של השירות, או מסירים את הסימון.",
      save: "שמירה",
      cancel: "ביטול",
      savedHeading: "השירותים שלך",
      firstBadge: "ראשון",
      backupBadge: "גיבוי",
      missingKeyBadge: "חסר מפתח",
      makeFirst: "להפוך לראשון",
      makeFirstLabel: (name) => `להפוך את ${name} לראשון`,
      fallbackHint: "אם הראשון עמוס או נכשל, עוברים לבד לגיבוי.",
      details: "מודל ומפתחות נוספים",
      localDetails: "מודל וכתובת",
      modelLabel: "מודל",
      urlLabel: (name) => `כתובת URL של ${name}`,
      apiKeyLabel: (name, count) => `מפתח${count > 1 ? "ות" : ""} API של ${name}`,
      addKey: "הוספה",
      removeKey: "הסרה",
      removeProviderLabel: (name) => `הסרת ${name}`,
      removeKeyLabel: (name, key) => `הסרת המפתח ${key} של ${name}`,
      addProviderButton: "+ הוספת שירות",
      favoriteWithoutKey: "אין לי מפתח, להמשיך עם צ'אט חינמי",
      favoriteSummary: (name) => `צ'אט חינמי מועדף: ${name}`,
      favoriteGroupAriaLabel: "אפליקציית AI חינמית מועדפת",
      favoriteNone: "ללא",
      favoriteHint: "רק העדפה שמורה. בחירה כאן לא פותחת שום דבר.",
      glossaryLinkText: "חדשים בעולם סוכני ה-AI? מה זה פרומפט, מודל או מפתח API?",
    },
    askExternally: {
      askButton: (name) => `שאלו את ${name}`,
      openedPrefix: (name) => `${name} נפתח`,
      openedWithQuestion: " עם השאלה שלכם כבר ממולאת",
      copiedToClipboard: " — היא גם הועתקה ללוח.",
    },
    noProvider: {
      lead: "עדיין לא הגדרתם ספק AI.",
      openSettings: "פתיחת הגדרות AI",
      noFavoriteHint: "או שמרו אפליקציית AI חינמית מועדפת בהגדרות כדי לדלג לגמרי על מפתחות API.",
      orDivider: "או",
    },
    conversationIntro: {
      text: "אתם משוחחים עם AI — התשובות עלולות להיות שגויות, בדקו כל דבר חשוב בעצמכם.",
    },
  },
};

export function resolveStrings(locale: Locale): Strings {
  return STRINGS[locale];
}

export function dirFor(locale: Locale): "rtl" | "ltr" {
  return RTL_LOCALES.includes(locale) ? "rtl" : "ltr";
}
