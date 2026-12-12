"""Builds src/lib/i18n.ts and adds every language to public/phrases.json.

Hindi, Tamil and English texts are written by us. Malayalam, Telugu, Kannada, Bengali, Marathi,
Gujarati, Punjabi and Odia come from Sarvam translation (mayura:v1, natural spoken style, native
script), each checked by translating it back to English (translations.json keeps both).

Machine translation got 115 of the 464 texts wrong in ways a patient or nurse would notice ("back"
as "behind me", "call the doctor" as "phone the doctor", pain levels blurred, other scripts mixed
in): those are corrected by hand in OVERRIDES below, each re-checked by back-translation, and the
self-test (scripts/selftest.ts) rejects any text not written purely in its own script.

Usage: python scripts/build-i18n.py scripts/i18n/sarvam-translations.json
(scripts/i18n/make_translations.py regenerates that file with a SARVAM_API_KEY in .env.)
"""
import json
import sys

LANGS = ["en", "hi", "ta", "ml", "te", "kn", "bn", "mr", "gu", "pa", "od"]
NEW = ["ml", "te", "kn", "bn", "mr", "gu", "pa", "od"]
tr = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "scripts/i18n/sarvam-translations.json", encoding="utf8"))


# Corrections where the machine translation was wrong (each checked by back-translation).
# Machine translation took "back" as "behind", "head" as "mind", "call" as "phone", "suction" as
# "absorption", "turn me over" as "lift me up", mixed up pain levels, and so on. Each correction below
# uses the ordinary spoken word for the body part or request.
OVERRIDES = {
    ("kn", "r:got_it"): "ನಿಮ್ಮ ಸಂದೇಶ ತಲುಪಿದೆ.",  # Sarvam returned Telugu script for this one
    # "In my back" (the body part, not "behind me")
    ("ml", "p:back"): "എന്റെ മുതുകിൽ", ("te", "p:back"): "నా వీపులో", ("kn", "p:back"): "ನನ್ನ ಬೆನ್ನಲ್ಲಿ",
    ("bn", "p:back"): "আমার পিঠে", ("mr", "p:back"): "माझ्या पाठीत", ("pa", "p:back"): "ਮੇਰੀ ਪਿੱਠ ਵਿੱਚ",
    ("od", "p:back"): "ମୋ ପିଠିରେ",
    # "In my head" (not "mind"), "In my chest" (not "heart"), "In my leg" (not "knee")
    ("te", "p:head"): "నా తలలో", ("mr", "p:head"): "माझ्या डोक्यात", ("gu", "p:head"): "મારા માથામાં",
    ("pa", "p:head"): "ਮੇਰੇ ਸਿਰ ਵਿੱਚ", ("te", "p:chest"): "నా ఛాతీలో", ("ml", "p:chest"): "എന്റെ നെഞ്ചിൽ",
    ("pa", "p:leg"): "ਮੇਰੀ ਲੱਤ ਵਿੱਚ",
    # "Please turn me over" (onto my side, not "lift me up")
    ("kn", "p:turn"): "ದಯವಿಟ್ಟು ನನ್ನನ್ನು ಮಗ್ಗುಲು ತಿರುಗಿಸಿ", ("mr", "p:turn"): "कृपया मला कुशीवर वळवा",
    ("gu", "p:turn"): "કૃપા કરીને મને પડખું ફેરવો", ("od", "p:turn"): "ଦୟାକରି ମୋତେ କଡ଼ ଲେଉଟାଇ ଦିଅନ୍ତୁ",
    # "I need suction" (the medical word)
    ("te", "p:suction"): "నాకు సక్షన్ కావాలి", ("kn", "p:suction"): "ನನಗೆ ಸಕ್ಷನ್ ಬೇಕು",
    ("pa", "p:suction"): "ਮੈਨੂੰ ਸਕਸ਼ਨ ਚਾਹੀਦਾ ਹੈ", ("od", "p:suction"): "ମୋତେ ସକ୍‌ସନ୍ ଦରକାର",
    # "Call the nurse / doctor" (summon, not phone)
    ("te", "p:call_nurse"): "సహాయం! నర్సును పిలవండి", ("kn", "p:call_nurse"): "ಸಹಾಯ! ನರ್ಸ್ ಅನ್ನು ಕರೆಯಿರಿ",
    ("bn", "p:call_nurse"): "সাহায্য করুন! নার্সকে ডাকুন", ("mr", "p:call_nurse"): "मदत करा! नर्सला बोलवा",
    ("gu", "p:call_nurse"): "મદદ કરો! નર્સને બોલાવો", ("pa", "p:call_nurse"): "ਮਦਦ ਕਰੋ! ਨਰਸ ਨੂੰ ਬੁਲਾਓ",
    ("od", "p:call_nurse"): "ସାହାଯ୍ୟ କରନ୍ତୁ! ନର୍ସଙ୍କୁ ଡାକନ୍ତୁ",
    ("te", "p:call_doctor"): "డాక్టర్‌ని పిలవండి", ("kn", "p:call_doctor"): "ಡಾಕ್ಟರನ್ನು ಕರೆಯಿರಿ",
    ("bn", "p:call_doctor"): "ডাক্তারকে ডাকুন", ("mr", "p:call_doctor"): "डॉक्टरांना बोलवा",
    ("gu", "p:call_doctor"): "ડૉક્ટરને બોલાવો", ("pa", "p:call_doctor"): "ਡਾਕਟਰ ਨੂੰ ਬੁਲਾਓ",
    ("od", "p:call_doctor"): "ଡାକ୍ତରଙ୍କୁ ଡାକନ୍ତୁ",
    # pain levels: little / quite a lot / very bad, with the word for pain and three distinct levels
    ("bn", "p:pain_mild"): "একটু ব্যথা", ("mr", "p:pain_mild"): "थोडी वेदना", ("od", "p:pain_mild"): "ଟିକେ ଯନ୍ତ୍ରଣା",
    ("gu", "p:pain_mild"): "થોડો દુખાવો",
    ("ml", "p:pain_moderate"): "ധാരാളം വേദനയുണ്ട്", ("bn", "p:pain_moderate"): "বেশ ব্যথা",
    ("mr", "p:pain_moderate"): "बरीच वेदना", ("pa", "p:pain_moderate"): "ਕਾਫ਼ੀ ਦਰਦ ਹੈ",
    ("od", "p:pain_moderate"): "ବହୁତ ଯନ୍ତ୍ରଣା",
    ("bn", "p:severe_pain"): "খুব বেশি ব্যথা", ("gu", "p:severe_pain"): "દુખાવો અસહ્ય છે",
    ("od", "p:severe_pain"): "ଯନ୍ତ୍ରଣା ବହୁତ ବେଶୀ",
    # "I can't breathe", "I feel like vomiting", "Raise the bed", "Stop, that is enough"
    ("bn", "p:cant_breathe"): "আমি শ্বাস নিতে পারছি না", ("od", "p:cant_breathe"): "ମୁଁ ନିଶ୍ୱାସ ନେଇପାରୁନି",
    ("gu", "p:cant_breathe"): "મને શ્વાસ નથી લેવાતો",
    ("mr", "p:nausea"): "मला मळमळतंय", ("pa", "p:nausea"): "ਮੈਨੂੰ ਉਲਟੀ ਵਰਗਾ ਲੱਗ ਰਿਹਾ ਹੈ",
    ("od", "p:nausea"): "ମୋତେ ବାନ୍ତି ଲାଗୁଛି",
    ("ml", "p:bed_up"): "കട്ടിൽ ഒന്ന് ഉയർത്തൂ", ("mr", "p:bed_up"): "बेड थोडा वर करा",
    ("bn", "p:stop"): "থামুন, যথেষ্ট হয়েছে", ("kn", "p:stop"): "ನಿಲ್ಲಿಸಿ, ಸಾಕು", ("te", "p:stop"): "ఆపండి, ఇక చాలు",
    # overstated or ungrammatical, or a gendered form where the Hindi is neutral
    ("bn", "p:pain"): "আমার ব্যথা করছে", ("od", "p:pain"): "ମୋତେ ଯନ୍ତ୍ରଣା ହେଉଛି",
    ("mr", "p:bathroom"): "मला बाथरूमला जायचं आहे", ("mr", "p:hot"): "मला गरम होतंय",
    ("pa", "p:sleep"): "ਮੈਨੂੰ ਨੀਂਦ ਆ ਰਹੀ ਹੈ", ("pa", "p:scared"): "ਮੈਨੂੰ ਡਰ ਲੱਗ ਰਿਹਾ ਹੈ",
    ("mr", "p:medicine"): "मला माझं औषध हवं आहे", ("gu", "p:fan"): "કૃપા કરીને પંખો ચાલુ કરો",
    ("kn", "p:thanks"): "ಧನ್ಯವಾದಗಳು",
    # labels: nouns, as on the cards
    ("kn", "l:needs"): "ಅಗತ್ಯಗಳು", ("gu", "l:needs"): "જરૂરિયાતો", ("od", "l:needs"): "ଆବଶ୍ୟକତା",
    ("kn", "l:body"): "ಎಲ್ಲಿ ನೋವಾಗ್ತಿದೆ", ("od", "l:body"): "କେଉଁଠି ଯନ୍ତ୍ରଣା", ("pa", "l:body"): "ਕਿੱਥੇ ਦਰਦ ਹੈ",
    ("te", "l:people"): "మనుషులు",
    ("ml", "l:urgent"): "അടിയന്തിരം", ("te", "l:urgent"): "అత్యవసరం", ("mr", "l:urgent"): "आणीबाणी", ("pa", "l:urgent"): "ਐਮਰਜੈਂਸੀ",
    # replies: "two minutes" came out as "two people" (te, kn); other scripts mixed in (bn, ta)
    ("te", "r:two_min"): "రెండు నిమిషాల్లో ఎవరైనా వస్తారు.", ("kn", "r:two_min"): "ಎರಡು ನಿಮಿಷದಲ್ಲಿ ಯಾರಾದರೂ ಬರುತ್ತಾರೆ.",
    ("bn", "r:got_it"): "আপনার বার্তা পৌঁছেছে।", ("ta", "r:got_it"): "உங்கள் செய்தி கிடைத்தது.",
    # clinical reviewer's spot-check: overturn -> turn onto my side, reflexive "fan", string cot,
    # "lift the bedding" -> raise the head end, gender agreement, "drowsy" vs "want to sleep"
    ("bn", "p:turn"): "আমাকে পাশ ফিরিয়ে দিন", ("kn", "p:fan"): "ದಯವಿಟ್ಟು ಫ್ಯಾನ್ ಹಾಕಿ",
    ("pa", "p:bed_up"): "ਬੈੱਡ ਉੱਚਾ ਕਰੋ", ("bn", "p:bed_up"): "বিছানার মাথার দিকটা উঁচু করুন",
    ("od", "p:bed_up"): "ବେଡର ମୁଣ୍ଡ ପାଖ ଉଚ୍ଚ କରନ୍ତୁ", ("gu", "p:chest"): "મારી છાતીમાં",
    ("mr", "r:doctor"): "डॉक्टरांना बोलावलं जात आहे.", ("pa", "p:sleep"): "ਮੈਨੂੰ ਸੌਣਾ ਹੈ", ("gu", "p:okay"): "હું ઠીક છું",
    # pain levels that read alike: "severe" now says "unbearable"; Gujarati moderate was "very"
    ("te", "p:severe_pain"): "నొప్పి భరించలేనంతగా ఉంది", ("kn", "p:severe_pain"): "ನೋವು ತಡೆಯಲಾಗುತ್ತಿಲ್ಲ",
    ("od", "p:severe_pain"): "ଯନ୍ତ୍ରଣା ସହି ହେଉନି", ("gu", "p:pain_moderate"): "ઘણો દુખાવો છે",
    # new phrases: wrong meanings ("salty mouth", "spit out", throat for neck), pipe -> medical tube
    ("pa", "p:bleeding"): "ਖੂਨ ਨਿਕਲ ਰਿਹਾ ਹੈ", ("gu", "p:chest_pain"): "મારી છાતી દુખે છે",
    ("te", "p:dry_mouth"): "నా నోరు ఎండిపోయింది",
    ("bn", "p:neck"): "আমার ঘাড়ে", ("gu", "p:neck"): "મારી ગરદનમાં", ("mr", "p:neck"): "माझ्या मानेत", ("pa", "p:neck"): "ਮੇਰੀ ਗਰਦਨ ਵਿੱਚ",
    ("gu", "p:saliva"): "મારાથી લાળ ગળાતી નથી", ("od", "p:saliva"): "ମୁଁ ଛେପ ଗିଳି ପାରୁନି", ("pa", "p:saliva"): "ਮੇਰੇ ਤੋਂ ਥੁੱਕ ਨਹੀਂ ਨਿਗਲੀ ਜਾ ਰਹੀ",
    ("bn", "p:tube"): "আমার টিউবে কিছু সমস্যা হচ্ছে", ("kn", "p:tube"): "ನನ್ನ ಟ್ಯೂಬ್‌ನಲ್ಲಿ ಏನೋ ಸಮಸ್ಯೆ ಇದೆ",
    ("gu", "p:tube"): "મારી ટ્યુબમાં કંઈક ગડબડ છે", ("mr", "p:tube"): "माझ्या ट्यूबमध्ये काहीतरी बिघाड आहे",
    ("od", "p:tube"): "ମୋ ଟ୍ୟୁବରେ କିଛି ସମସ୍ୟା ଅଛି", ("te", "p:tube"): "నా ట్యూబ్‌లో ఏదో సమస్య ఉంది",
    ("bn", "p:urine"): "আমার প্রস্রাব করতে হবে", ("te", "p:urine"): "నేను మూత్రానికి వెళ్ళాలి",
    ("bn", "p:voice_back"): "আমার গলার স্বর কি আবার ফিরে আসবে?", ("od", "p:voice_back"): "ମୋ ସ୍ୱର ପୁଣି ଫେରିବ କି?",
    ("te", "p:voice_back"): "నా స్వరం మళ్ళీ వస్తుందా?",
}


def sarvam(lang, key, fallback):
    return OVERRIDES.get((lang, key)) or tr.get(lang, {}).get(key, {}).get("text") or fallback


# ---- phrases: add the new languages (hi/en/ta stay as written)
phrases = json.load(open("public/phrases.json", encoding="utf8"))
for p in phrases:
    for lang in NEW:
        p[lang] = sarvam(lang, f"p:{p['id']}", p["en"])
with open("public/phrases.json", "w", encoding="utf8", newline="\n") as f:
    f.write("[\n" + ",\n".join("  " + json.dumps(p, ensure_ascii=False) for p in phrases) + "\n]\n")

# ---- labels, replies, reading paragraph
CURATED = {
    "l:elseOpt": {"en": "Something else", "hi": "कुछ और", "ta": "வேறு ஏதாவது"},
    "l:needs": {"en": "Needs", "hi": "ज़रूरतें", "ta": "தேவைகள்"},
    "l:body": {"en": "Where it hurts", "hi": "दर्द कहाँ", "ta": "எங்கே வலி"},
    "l:people": {"en": "People", "hi": "लोग", "ta": "நபர்கள்"},
    "l:feelings": {"en": "Feelings", "hi": "भावनाएँ", "ta": "உணர்வுகள்"},
    "l:answers": {"en": "Answers", "hi": "जवाब", "ta": "பதில்கள்"},
    "l:urgent": {"en": "Urgent", "hi": "आपातकाल", "ta": "அவசரம்"},
    "r:coming": {"en": "Help is coming now.", "hi": "मदद अभी आ रही है।"},
    "r:two_min": {"en": "Someone will come in two minutes.", "hi": "कोई दो मिनट में आएगा।"},
    "r:doctor": {"en": "The doctor is being called.", "hi": "डॉक्टर को बुलाया जा रहा है।"},
    "r:got_it": {"en": "Your message has been received.", "hi": "आपका संदेश मिल गया है।"},
    "r:again": {"en": "Please say it again.", "hi": "कृपया फिर से बताइए।"},
    "a:read": {
        "en": "Hello, my name is ___. I live with my family. In the morning I like a cup of tea and the newspaper. In the evening we all sit together and talk about our day.",
        "hi": "नमस्ते, मेरा नाम ___ है। मैं अपने परिवार के साथ रहता हूँ। सुबह मुझे चाय पीना और अख़बार पढ़ना अच्छा लगता है। शाम को हम सब साथ बैठकर बातें करते हैं।",
        "ta": "வணக்கம், என் பெயர் ___. நான் என் குடும்பத்துடன் வசிக்கிறேன். காலையில் டீ குடித்து செய்தித்தாள் படிப்பது எனக்குப் பிடிக்கும். மாலையில் நாங்கள் எல்லோரும் சேர்ந்து பேசுவோம்.",
    },
}


def text(key, lang):
    cur = CURATED.get(key, {})
    if lang in cur:
        return cur[lang]
    if key == "a:read":  # the name line, then the rest
        name = sarvam(lang, "a:name", "")
        rest = sarvam(lang, "a:read", "")
        return f"{name} {rest}".strip() if name and rest and "___" in name else cur["en"]
    return sarvam(lang, key, cur.get("en", ""))


def table(key):
    return "{ " + ", ".join(f"{l}: {json.dumps(text(key, l), ensure_ascii=False)}" for l in LANGS) + " }"


REPLY_LABELS = [("coming", "Coming now"), ("two_min", "In 2 minutes"), ("doctor", "Calling the doctor"), ("got_it", "Got it"), ("again", "Say it again")]
cats = ["needs", "body", "people", "feelings", "answers", "urgent"]
ts = [
    "// Generated by scripts/build-i18n.py: patient-facing words in all 11 languages.",
    "// Hindi, Tamil and English are written by us; the other eight are Sarvam translations checked by",
    "// back-translation to English. Edit scripts/build-i18n.py, not this file.",
    'import type { Category, Lang } from "./types";',
    "",
    f"export const ELSE_LABEL: Record<Lang, string> = {table('l:elseOpt')};",
    "",
    "export const CATEGORY_LABEL: Record<Category, Record<Lang, string>> = {",
    *[f"  {c}: {table('l:' + c)}," for c in cats],
    "};",
    "",
    "/** The nurse's quick replies, spoken at the bedside in the patient's language. */",
    "export const REPLIES: { id: string; label: string; text: Record<Lang, string> }[] = [",
    *[f"  {{ id: {json.dumps(i)}, label: {json.dumps(lbl)}, text: {table('r:' + i)} }}," for i, lbl in REPLY_LABELS],
    "];",
    "",
    "/** About 15 seconds of natural speech for the own-voice reference clip. */",
    f"export const READ_ALOUD: Record<Lang, string> = {table('a:read')};",
    "",
]
open("src/lib/i18n.ts", "w", encoding="utf8", newline="\n").write("\n".join(ts))

# ---- the server's list of phrase texts: a cloned voice may only say these (no arbitrary speech)
texts = sorted({p[l].strip() for p in phrases for l in LANGS} | {text(f"r:{i}", l).strip() for i, _ in REPLY_LABELS for l in LANGS})
open("server/phrase-texts.ts", "w", encoding="utf8", newline="\n").write(
    "// Generated by scripts/build-i18n.py from public/phrases.json: every phrase in every language.\n"
    "// A patient's cloned voice may only say these, so it can never be made to say anything else.\n"
    "export const PHRASE_TEXTS: ReadonlySet<string> = new Set([\n"
    + "".join(f"  {json.dumps(t, ensure_ascii=False)},\n" for t in texts)
    + "]);\n"
)

# ---- review sheet: every Sarvam text with its back-translation
if tr:
    rows = []
    for lang in NEW + ["ta"]:
        for key, v in tr.get(lang, {}).items():
            rows.append(f"{lang} | {key} | {v['en']} | {v['text']} | back: {v['back']} | {v['mode']}")
    open("i18n-review.txt", "w", encoding="utf8").write("\n".join(rows) + "\n")
    print("review sheet: i18n-review.txt,", len(rows), "rows")
print("wrote src/lib/i18n.ts, public/phrases.json and server/phrase-texts.ts")
