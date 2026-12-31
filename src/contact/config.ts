export const CONTACT_RECIPIENT_LABEL = "Jugal HR";
export const CONTACT_RECIPIENT_ADDRESS = "jaeger-scrub+bashcreator@mail.grokbot.com";
export const CONTACT_CATEGORIES = ["Bug", "Suggestion", "Rules question", "Other"] as const;
export type ContactCategory = (typeof CONTACT_CATEGORIES)[number];
export const CONTACT_COMMENT_LIMIT = 1800;
export const CONTACT_MAILTO_LIMIT = 2000;
export const CONTACT_DRAFT_KEY = "bash-creator-contact-draft";
export const CONTACT_TRIM_NOTE = "[Comment trimmed to keep the email short.]";
