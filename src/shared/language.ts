export type ReplyLanguage = "english" | "hinglish" | "hindi";

/** common Hindi words written in Latin letters (Hinglish) */
const HINGLISH = new Set(
  `hai h hain hun hu hoon ho tha thi the kya kyu kyun kyon kaise kaisa kese kesa kaha kahan kab kon kaun kitna kitne
  mujhe mujhko mera meri mere mein main mai me hum hame humein tum tumhe tera teri tere aap aapka apna apni apne
  ye yeh vo woh wo voh isme usme iska uska iski uski inhe unhe ise use isse usse
  nhi nahi nahin na mat bhi bhai bro yaar yr acha accha achha thik theek shi sahi bas bs abhi ab phir fir
  kr kar karo kro karna krna karke krke kiya kia kiye kie karta krta karte krte karti krti raha rha rahi rhi rahe rhe
  de do dena dede dijiye diya diye le lo lena leke dekh dekho dekhna bata batao btao bta bol bolo bata sun suno
  chahiye chahye chaiye chahta chahti chahte hona hota hoti hote hogi hoga honge sakta sakti sakte skta skti
  aur or ya ki ka ke ko se par pr pe tak sath saath liye lie jaise jese vaise vese jab tab agar agr toh to
  kuch kuchh sab sabko sabhi koi kisi kaam kam jaldi zara jra thoda thodi bahut bht bohot jyada zyada
  nikal nikalo nikaal bana banao bnao bna bnade banade likh likho bhej bhejo samjha samjho pata pta`
    .split(/\s+/)
    .filter(Boolean),
);

/** words that are both English and Hinglish-looking, so they don't count */
const AMBIGUOUS = new Set([
  "main",
  "me",
  "to",
  "or",
  "do",
  "so",
  "par",
  "use",
  "the",
  "bus",
  "kam",
  "na",
  "ho",
]);

/** Which language the user wrote this message in. */
export function detectLanguage(text: string): ReplyLanguage | null {
  const clean = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/https?:\/\/\S+/g, " ");
  const devanagari = (clean.match(/[ऀ-ॿ]/g) ?? []).length;
  const latin = (clean.match(/[A-Za-z]/g) ?? []).length;
  if (devanagari > 0 && devanagari >= latin) return "hindi";
  const words = clean.toLowerCase().match(/[a-z]+/g) ?? [];
  if (!words.length) return devanagari ? "hindi" : null;
  const hits = words.filter((w) => HINGLISH.has(w) && !AMBIGUOUS.has(w)).length;
  // "kya", "bhai", "mujhe" … are rare in English; two of them (or one in a
  // short message) means Hinglish
  if (hits >= 2 || (hits === 1 && words.length <= 4)) return "hinglish";
  if (hits / words.length >= 0.15) return "hinglish";
  return "english";
}

/**
 * A line for the system prompt so the agent answers in the language of the
 * user's latest message, not of earlier messages or saved memories.
 */
export function languageRule(latest: string | undefined): string {
  const lang = latest ? detectLanguage(latest) : null;
  if (!lang) return "";
  const say =
    lang === "english"
      ? "The user's latest message is in English. Reply in English only, with no Hindi or Hinglish words, even if earlier messages, your welcome message or saved memories are in Hinglish."
      : lang === "hindi"
        ? "The user's latest message is in Hindi. Reply in Hindi (Devanagari script), keeping technical terms in English."
        : "The user's latest message is in Hinglish (Hindi written in English letters, mixed with English). Reply in natural Hinglish the same way, keeping technical terms in English, even if earlier messages were in English.";
  return `\n\nLanguage: ${say} If the user switches language later, switch with them.`;
}
