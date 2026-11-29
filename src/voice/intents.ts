/**
 * Understanding what the user said: keyword-based intent and answer parsing in six languages.
 *
 * Deliberately simple and explainable: every intent is a list of words or phrases per language. English words are
 * always accepted too, because people in India often mix them in ("start karo", "next").
 * When several intents match, the longest matching phrase wins ("start session" → session, "voice off" → mute).
 */
import type { Lang } from '../i18n'

export type Command =
  | 'home' | 'setup' | 'calibrate' | 'session' | 'progress' | 'face'
  | 'start' | 'next' | 'repeat' | 'stop' | 'status' | 'record'
  | 'mute' | 'unmute' | 'help'
export type Answer = 'yes' | 'no' | 'left' | 'right' | 'ischemic' | 'hemorrhagic' | 'unknown' | 'mild' | 'moderate' | 'severe'
export type Intent = Command | Answer | `lang:${Lang}`

type Table = Partial<Record<Command | Answer, string[]>>

const KEYWORDS: Record<Lang, Table> = {
  en: {
    face: ['face', 'mouth', 'smile exercise', 'facial'],
    home: ['home', 'main page', 'go back'],
    setup: ['profile', 'plan', 'setup', 'set up'],
    calibrate: ['healthy hand', 'calibrate', 'good hand'],
    session: ['session', 'exercise', 'practice', 'workout'],
    progress: ['progress', 'report', 'history', 'results'],
    start: ['start', 'begin', "let's go", 'go ahead'],
    next: ['next', 'skip'],
    repeat: ['repeat', 'again', 'what should i do', 'instruction', 'say that again'],
    stop: ['stop', 'end', 'finish', 'quit', 'done'],
    status: ['how am i doing', 'my score', 'score', 'status'],
    record: ['record', 'capture', 'save pose'],
    mute: ['mute', 'be quiet', 'voice off', 'silence'],
    unmute: ['unmute', 'voice on', 'speak again'],
    help: ['help', 'what can i say', 'commands'],
    yes: ['yes', 'yeah', 'yep', 'okay', 'ok', 'correct', 'sure', 'right yes'],
    no: ['no', 'nope', 'wrong', 'cancel'],
    left: ['left'],
    right: ['right'],
    ischemic: ['ischemic', 'ischaemic', 'clot', 'blockage'],
    hemorrhagic: ['hemorrhagic', 'haemorrhagic', 'bleed', 'bleeding', 'hemorrhage'],
    unknown: ["don't know", 'do not know', 'not sure', 'unknown', 'no idea'],
    mild: ['mild', 'slight', 'little', 'a bit'],
    moderate: ['moderate', 'medium', 'some'],
    severe: ['severe', 'very weak', 'a lot', "can't move", 'cannot move'],
  },
  hi: {
    face: ['चेहरा', 'चेहरे', 'मुंह', 'मुँह'],
    home: ['होम', 'मुख्य पेज', 'वापस'],
    setup: ['प्रोफ़ाइल', 'प्रोफाइल', 'योजना', 'प्लान'],
    calibrate: ['स्वस्थ हाथ', 'अच्छा हाथ', 'सही हाथ'],
    session: ['सेशन', 'व्यायाम', 'अभ्यास', 'एक्सरसाइज'],
    progress: ['प्रगति', 'रिपोर्ट', 'प्रोग्रेस'],
    start: ['शुरू', 'चालू करो', 'स्टार्ट'],
    next: ['अगला', 'आगे', 'छोड़ो', 'छोड़ दो', 'स्किप', 'नेक्स्ट'],
    repeat: ['दोबारा', 'फिर से', 'क्या करना है', 'दोहराओ'],
    stop: ['रुको', 'बंद करो', 'ख़त्म', 'खत्म', 'स्टॉप', 'बस'],
    status: ['कैसा कर रहा', 'कैसा कर रही', 'कैसा चल रहा', 'स्कोर'],
    record: ['रिकॉर्ड', 'रिकॉर्ड करो'],
    mute: ['चुप', 'आवाज़ बंद', 'आवाज बंद'],
    unmute: ['आवाज़ चालू', 'आवाज चालू'],
    help: ['मदद', 'क्या बोल सकता', 'क्या बोल सकती', 'हेल्प'],
    yes: ['हाँ', 'हां', 'जी हां', 'ठीक है', 'सही है', 'हा'],
    no: ['नहीं', 'ना', 'गलत', 'रद्द'],
    left: ['बायाँ', 'बायां', 'बाएं', 'बाया', 'बाएँ', 'लेफ्ट'],
    right: ['दायाँ', 'दायां', 'दाएं', 'दाया', 'दाएँ', 'राइट'],
    ischemic: ['इस्केमिक', 'थक्का', 'क्लॉट', 'ब्लॉकेज'],
    hemorrhagic: ['हेमोरेजिक', 'रक्तस्राव', 'खून', 'ब्लीडिंग'],
    unknown: ['पता नहीं', 'मालूम नहीं', 'नहीं पता'],
    mild: ['हल्की', 'हल्का', 'थोड़ी', 'थोड़ा'],
    moderate: ['मध्यम', 'बीच का', 'कुछ'],
    severe: ['गंभीर', 'बहुत', 'ज़्यादा', 'ज्यादा'],
  },
  bn: {
    face: ['মুখ', 'মুখের'],
    home: ['হোম', 'মূল পাতা'],
    setup: ['প্রোফাইল', 'পরিকল্পনা', 'প্ল্যান'],
    calibrate: ['সুস্থ হাত', 'ভালো হাত'],
    session: ['সেশন', 'ব্যায়াম', 'অনুশীলন'],
    progress: ['অগ্রগতি', 'রিপোর্ট'],
    start: ['শুরু', 'স্টার্ট'],
    next: ['পরের', 'পরবর্তী', 'বাদ দাও', 'স্কিপ'],
    repeat: ['আবার', 'কী করব', 'আবার বলো'],
    stop: ['থামো', 'থামুন', 'বন্ধ করো', 'শেষ'],
    status: ['কেমন করছি', 'স্কোর'],
    record: ['রেকর্ড'],
    mute: ['চুপ', 'শব্দ বন্ধ', 'আওয়াজ বন্ধ'],
    unmute: ['শব্দ চালু', 'আওয়াজ চালু'],
    help: ['সাহায্য', 'হেল্প'],
    yes: ['হ্যাঁ', 'হ্যা', 'ঠিক আছে', 'হাঁ'],
    no: ['না', 'ভুল', 'বাতিল'],
    left: ['বাম', 'বাঁ'],
    right: ['ডান'],
    ischemic: ['ইস্কেমিক', 'জমাট'],
    hemorrhagic: ['হেমোরেজিক', 'রক্তক্ষরণ'],
    unknown: ['জানি না', 'নিশ্চিত নই'],
    mild: ['হালকা', 'অল্প'],
    moderate: ['মাঝারি'],
    severe: ['গুরুতর', 'খুব বেশি'],
  },
  ta: {
    face: ['முகம்', 'வாய்'],
    home: ['முகப்பு'],
    setup: ['சுயவிவரம்', 'திட்டம்'],
    calibrate: ['ஆரோக்கியமான கை', 'நல்ல கை'],
    session: ['அமர்வு', 'பயிற்சி'],
    progress: ['முன்னேற்றம்', 'அறிக்கை'],
    start: ['தொடங்கு', 'ஆரம்பி', 'ஸ்டார்ட்'],
    next: ['அடுத்து', 'அடுத்தது', 'தவிர்'],
    repeat: ['மீண்டும்', 'திரும்ப சொல்'],
    stop: ['நிறுத்து', 'முடி', 'போதும்'],
    status: ['எப்படி செய்கிறேன்', 'மதிப்பெண்'],
    record: ['பதிவு'],
    mute: ['அமைதி', 'குரல் அணை'],
    unmute: ['குரல் இயக்கு'],
    help: ['உதவி'],
    yes: ['ஆம்', 'ஆமாம்', 'சரி'],
    no: ['இல்லை', 'வேண்டாம்'],
    left: ['இடது'],
    right: ['வலது'],
    ischemic: ['இஸ்கீமிக்', 'உறைவு'],
    hemorrhagic: ['ஹெமரேஜிக்', 'கசிவு', 'இரத்தப்போக்கு'],
    unknown: ['தெரியாது'],
    mild: ['லேசான', 'லேசு', 'கொஞ்சம்'],
    moderate: ['மிதமான'],
    severe: ['கடுமையான', 'மிகவும்'],
  },
  te: {
    face: ['ముఖం', 'నోరు'],
    home: ['హోమ్'],
    setup: ['ప్రొఫైల్', 'ప్రణాళిక'],
    calibrate: ['ఆరోగ్యకరమైన చేయి', 'మంచి చేయి'],
    session: ['సెషన్', 'వ్యాయామం', 'సాధన'],
    progress: ['పురోగతి', 'రిపోర్ట్'],
    start: ['ప్రారంభించు', 'ప్రారంభం', 'మొదలు', 'స్టార్ట్'],
    next: ['తర్వాత', 'తరువాత', 'దాటవేయి'],
    repeat: ['మళ్లీ', 'మళ్ళీ'],
    stop: ['ఆపు', 'ఆపండి', 'ముగించు'],
    status: ['ఎలా చేస్తున్నాను', 'స్కోర్'],
    record: ['రికార్డ్'],
    mute: ['నిశ్శబ్దం', 'స్వరం ఆఫ్'],
    unmute: ['స్వరం ఆన్'],
    help: ['సహాయం'],
    yes: ['అవును', 'సరే'],
    no: ['కాదు', 'వద్దు'],
    left: ['ఎడమ'],
    right: ['కుడి'],
    ischemic: ['ఇస్కీమిక్', 'గడ్డ'],
    hemorrhagic: ['హెమరేజిక్', 'రక్తస్రావం'],
    unknown: ['తెలియదు'],
    mild: ['స్వల్ప', 'కొంచెం'],
    moderate: ['మధ్యస్థ'],
    severe: ['తీవ్ర', 'చాలా'],
  },
  mr: {
    face: ['चेहरा', 'तोंड'],
    home: ['होम', 'मुख्य पान'],
    setup: ['प्रोफाइल', 'योजना'],
    calibrate: ['निरोगी हात', 'चांगला हात'],
    session: ['सत्र', 'व्यायाम', 'सराव'],
    progress: ['प्रगती', 'अहवाल'],
    start: ['सुरू', 'स्टार्ट'],
    next: ['पुढे', 'पुढचा', 'पुढील', 'वगळा'],
    repeat: ['पुन्हा', 'परत सांगा'],
    stop: ['थांबा', 'थांब', 'बंद करा', 'संपवा'],
    status: ['कसं चाललंय', 'कसे करतोय', 'स्कोअर'],
    record: ['रेकॉर्ड'],
    mute: ['शांत', 'आवाज बंद'],
    unmute: ['आवाज चालू'],
    help: ['मदत'],
    yes: ['हो', 'होय', 'बरोबर'],
    no: ['नाही', 'चूक', 'रद्द'],
    left: ['डावा', 'डावी'],
    right: ['उजवा', 'उजवी'],
    ischemic: ['इस्केमिक', 'गुठळी'],
    hemorrhagic: ['हेमोरेजिक', 'रक्तस्राव'],
    unknown: ['माहीत नाही', 'माहित नाही'],
    mild: ['सौम्य', 'थोडा', 'थोडी'],
    moderate: ['मध्यम'],
    severe: ['गंभीर', 'खूप'],
  },
}

/** Language names, recognised in any language, so "Hindi" / "हिंदी" / "தமிழ்" switches the app. */
const LANGUAGE_NAMES: Record<Lang, string[]> = {
  en: ['english', 'इंग्लिश', 'अंग्रेज़ी', 'अंग्रेजी', 'ইংরেজি', 'ஆங்கிலம்', 'ఇంగ్లీష్', 'इंग्रजी'],
  hi: ['hindi', 'हिंदी', 'हिन्दी', 'হিন্দি', 'இந்தி', 'హిందీ'],
  bn: ['bengali', 'bangla', 'बंगाली', 'বাংলা', 'பெங்காலி', 'బెంగాలీ', 'बंगाली'],
  ta: ['tamil', 'तमिल', 'তামিল', 'தமிழ்', 'తమిళం'],
  te: ['telugu', 'तेलुगु', 'তেলুগু', 'தெலுங்கு', 'తెలుగు'],
  mr: ['marathi', 'मराठी', 'মারাঠি', 'மராத்தி', 'మరాఠీ'],
}

export function normalize(text: string): string {
  return text.toLowerCase().replace(/[.,!?;:"'“”‘’।॥]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Short single words must match a whole word ("no" must not match "know"); phrases match anywhere. */
function matches(text: string, tokens: Set<string>, keyword: string): boolean {
  // Keywords go through the same cleaning as speech, so "don't know" matches "dont know" and "don t know".
  const k = normalize(keyword)
  if (!k.includes(' ') && [...k].length <= 3) return tokens.has(k)
  return text.includes(k) || text.replace(/ /g, '').includes(k.replace(/ /g, ''))
}

export type Parsed = { best: Intent | null; all: Set<Intent>; text: string }

function scan(raw: string, lang: Lang, allowed: (i: Intent) => boolean): Parsed {
  const text = normalize(raw)
  const tokens = new Set(text.split(' '))
  const all = new Set<Intent>()
  let best: Intent | null = null
  let bestLen = 0
  const consider = (intent: Intent, words: string[] | undefined) => {
    if (!words || !allowed(intent)) return
    for (const w of words) {
      if (matches(text, tokens, w)) {
        all.add(intent)
        if (w.length > bestLen) {
          best = intent
          bestLen = w.length
        }
      }
    }
  }
  for (const table of lang === 'en' ? [KEYWORDS.en] : [KEYWORDS[lang], KEYWORDS.en]) {
    for (const [intent, words] of Object.entries(table)) consider(intent as Intent, words)
  }
  for (const [code, names] of Object.entries(LANGUAGE_NAMES)) consider(`lang:${code}` as Intent, names)
  return { best, all, text }
}

const COMMANDS = new Set<string>(['home', 'setup', 'calibrate', 'session', 'progress', 'face', 'start', 'next', 'repeat', 'stop', 'status', 'record', 'mute', 'unmute', 'help'])

/** What command, if any, the user gave. */
export function parseCommand(raw: string, lang: Lang): Parsed {
  return scan(raw, lang, i => COMMANDS.has(i) || i.startsWith('lang:'))
}

export type Slot = 'hand' | 'stroke' | 'severity' | 'yesno'
const SLOT_VALUES: Record<Slot, Answer[]> = {
  hand: ['left', 'right'],
  stroke: ['ischemic', 'hemorrhagic', 'unknown'],
  severity: ['mild', 'moderate', 'severe'],
  yesno: ['yes', 'no'],
}

/** The answer to a specific question, e.g. "my right hand" → right. Null when not understood. */
export function parseAnswer(raw: string, lang: Lang, slot: Slot): Answer | null {
  const values = SLOT_VALUES[slot] as Intent[]
  return scan(raw, lang, i => values.includes(i)).best as Answer | null
}

const NAME_FILLERS = [
  'my name is', "i'm", 'i am', 'this is', 'name is', 'call me',
  'मेरा नाम', 'मेरा नाम है', 'नाम है', 'है', 'मैं',
  'আমার নাম', 'আমি',
  'என் பெயர்', 'பெயர்', 'நான்',
  'నా పేరు', 'పేరు', 'నేను',
  'माझे नाव', 'माझं नाव', 'नाव', 'आहे', 'मी',
]

/** "My name is Asha" → "Asha". */
export function extractName(raw: string): string {
  let name = ` ${raw.replace(/[.,!?।]/g, ' ')} `
  for (const f of NAME_FILLERS.sort((a, b) => b.length - a.length)) {
    name = name.replace(new RegExp(`(^|\\s)${f.replace(/[.*+?^${}()|[\]\\']/g, '\\$&')}(?=\\s|$)`, 'gi'), ' ')
  }
  name = name.replace(/\s+/g, ' ').trim()
  return name.split(' ').slice(0, 3).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}
