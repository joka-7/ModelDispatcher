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
  addHeading: string;
  chooseStep: string;
  openSiteStep: string;
  pasteStep: string;
  installStep: string;
  addressStep: string;
  freeKey: string;
  noKey: string;
  add: string;
  added: (providerName: string) => string;
  incompleteKey: string;
  missingAddress: string;
  knownKey: string;
  severalHint: string;
  savedHeading: string;
  firstBadge: string;
  backupBadge: string;
  missingKeyBadge: string;
  /** `entry` is a provider's name with the end of the key. */
  moveUpLabel: (entry: string) => string;
  removeLabel: (entry: string) => string;
  fallbackHint: string;
  models: string;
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
      addHeading: "Add a key",
      chooseStep: "Choose a provider",
      openSiteStep: "Open the site and create a key",
      pasteStep: "Paste it here",
      installStep: "Install Ollama on this computer",
      addressStep: "Its address",
      freeKey: "free key",
      noKey: "no key, computer only",
      add: "Add",
      added: (name) => `${name} was added.`,
      incompleteKey: "This doesn't look like a whole key. Copy all of it from the provider's site.",
      missingAddress: "Type the address Ollama runs at.",
      knownKey: "This key is already in the list.",
      severalHint: "You can add several keys, also from the same provider.",
      savedHeading: "Your keys",
      firstBadge: "first",
      backupBadge: "backup",
      missingKeyBadge: "key missing",
      moveUpLabel: (entry) => `Move ${entry} up`,
      removeLabel: (entry) => `Remove ${entry}`,
      fallbackHint: "If a key is busy or fails, the next one takes over by itself.",
      models: "Choose a model",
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
      addHeading: "Ajouter une clé",
      chooseStep: "Choisissez un fournisseur",
      openSiteStep: "Ouvrez le site et créez une clé",
      pasteStep: "Collez-la ici",
      installStep: "Installez Ollama sur cet ordinateur",
      addressStep: "Son adresse",
      freeKey: "clé gratuite",
      noKey: "sans clé, sur ordinateur",
      add: "Ajouter",
      added: (name) => `${name} : ajouté.`,
      incompleteKey: "Cela ne ressemble pas à une clé entière. Copiez-la en entier depuis le site du fournisseur.",
      missingAddress: "Indiquez l'adresse d'Ollama.",
      knownKey: "Cette clé est déjà dans la liste.",
      severalHint: "Vous pouvez ajouter plusieurs clés, même du même fournisseur.",
      savedHeading: "Vos clés",
      firstBadge: "première",
      backupBadge: "secours",
      missingKeyBadge: "clé manquante",
      moveUpLabel: (entry) => `Monter ${entry}`,
      removeLabel: (entry) => `Supprimer ${entry}`,
      fallbackHint: "Si une clé est saturée ou échoue, la suivante prend le relais automatiquement.",
      models: "Choisir un modèle",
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
      addHeading: "הוספת מפתח",
      chooseStep: "בוחרים שירות",
      openSiteStep: "פותחים את האתר ויוצרים מפתח",
      pasteStep: "מדביקים אותו כאן",
      installStep: "מתקינים את Ollama במחשב הזה",
      addressStep: "הכתובת שלו",
      freeKey: "יש חינם",
      noKey: "בלי מפתח, רק במחשב",
      add: "הוספה",
      added: (name) => `${name} נוסף לרשימה.`,
      incompleteKey: "זה לא נראה כמו מפתח שלם. מעתיקים את כולו מהאתר של השירות.",
      missingAddress: "כותבים את הכתובת של Ollama.",
      knownKey: "המפתח הזה כבר ברשימה.",
      severalHint: "אפשר להוסיף כמה מפתחות, גם כמה מאותו שירות.",
      savedHeading: "המפתחות שלך",
      firstBadge: "ראשון",
      backupBadge: "גיבוי",
      missingKeyBadge: "חסר מפתח",
      moveUpLabel: (entry) => `להעלות את ${entry}`,
      removeLabel: (entry) => `למחוק את ${entry}`,
      fallbackHint: "אם מפתח עמוס או נכשל, עוברים לבד לבא אחריו.",
      models: "בחירת מודל",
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
