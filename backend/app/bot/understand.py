"""Turns typed or spoken words into the same codes the buttons send.
Plain word lists, so the main features work without any language model."""
import re

from app.voice.answer import is_watering_question

# "*" at the end means "starts with"; otherwise the whole word must match.
_INTENTS = [  # first match wins
    ("stop", "stop unsubscribe थांबवा बंद"),
    ("help112", "injured trapped drowning emergency जखमी घायल"),
    ("do:scheme", "scheme* subsid* yojana योजना* अनुदान* सब्सिडी"),
    ("do:damage", "damage* destroy* ruin* नुकसान* बर्बाद* खराब"),
    ("do:scheme", "loan* insurance कर्ज* विमा बीमा"),
    ("do:price", "price* rate rates sell mandi market भाव* दर बाजार* मंडी* विकू* बेच*"),
    ("do:sat", "satellite above ndvi उपग्रह* सॅटेलाइट सैटेलाइट"),
    ("do:leaf", "photo leaf spots पान पानाचा पानावर पानांवर पत्ता पत्ते पत्तों डाग धब्बे"),
    ("do:weather", "weather rain* forecast temperature हवामान* पाऊस* पावसा* मौसम* बारिश* तापमान*"),
    ("do:fert", "fertili* urea खत खते खताचा उर्वरक* खाद यूरिया युरिया"),
    ("do:water", "irrigat* सिंचन* सिंचाई* पाणी पानी"),
    ("do:menu", "menu help hi hello start मेनू मदत नमस्कार नमस्ते"),
]
_CHOICES = {
    "feel": [("feel:wet", "wet damp ओली ओला ओलसर गीली गीला"), ("feel:dry", "dry कोरडी कोरडा कोरडे सूखी सूखा"),
             ("feel:medium", "medium normal moist मध्यम ठीक")],
    "dmg_ask": [("dmg:no", "no not nothing fine नाही नको नहीं"), ("dmg:yes", "yes yeah some damage* होय हो झाले झालं हाँ हां हुआ नुकसान*")],
    "cause": [("cause:hail", "hail* गार* ओले ओला ओलावृष्टि"), ("cause:flood", "flood* waterlog* पूर पुर पाणी पाण्यामुळे बाढ़ पानी पाऊस पावसामुळे बारिश rain"),
              ("cause:wild animal", "animal* boar* pig* प्राणी प्राण्यांनी जनावर* जानवर* डुक्कर* सूअर*"),
              ("cause:landslide", "landslide* भूस्खलन दरड"), ("cause:after harvest", "harvest* काढणी* कटाई*"), ("cause:other", "other wind दुसरे दूसरा वारा वाऱ्यामुळे हवा")],
    "when": [("when:3", "today morning आज सकाळी सुबह"), ("when:24", "yesterday काल कल"), ("when:48", "two 2 २ दोन दो परवा परसों"),
             ("when:80", "before week three 3 ३ तीन आठवडा आठवड्यापूर्वी हफ्ते")],
    "remind": [("later", "no not नाही नहीं अजून अभी"), ("docket", "yes docket number होय हो हाँ हां डॉकेट नंबर")],
    "danger": [("safe", "yes ok okay safe covered होय हो ठीक हाँ हां सुरक्षित झाकले ढक")],
}
_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")


_CROPS = {
    "Onion": "onion* कांदा कांद्या* कांदे प्याज*", "Tomato": "tomato* टोमॅटो* टमाटर*", "Cotton": "cotton कापूस कापसा* कपास",
    "Soybean": "soybean* soya* सोयाबीन*", "Wheat": "wheat गहू गव्हा* गेहूँ गेहूं", "Rice": "rice paddy भात भाता* तांदूळ धान चावल",
    "Maize": "maize corn मका मक्या* मक्का", "Chickpea": "chickpea* gram हरभरा हरभऱ्या* चना चने", "Groundnut": "groundnut* peanut* भुईमूग* मूँगफली मूंगफली",
    "Potato": "potato* बटाटा बटाट्या* बटाटे आलू",
}


# Plain topics go straight to the right scheme; only other wording needs search by meaning.
_SCHEMES = [
    ("pmfby", "insurance insured damage* destroy* ruin* विमा विम्या* बीमा नुकसान* बर्बाद*"), ("kcc", "loan* credit कर्ज* ऋण"),
    ("pmksy", "drip sprinkler ठिबक तुषार ड्रिप स्प्रिंकलर"), ("soil-health-card", "soil माती मिट्टी"), ("e-nam", "online ऑनलाइन"),
]


def scheme(text: str) -> str | None:
    return next((s for s, words in _SCHEMES if _has(text, words)), None)


# "How is my farm?", "Tell me about my field", "शेत कसे आहे", "खेत का हाल बताओ"
_STATUS = re.compile(
    r"\b(?:how|condition|status|about|describe|summary|details?|everything)\b.{0,40}\b(?:farm|field|crops?)\b|"
    r"\b(?:farm|field|crops?)\b.{0,20}\b(?:condition|status|doing|report|summary|details?)\b|"
    r"(?:शेत|पीक|पिका|खेत|फसल).{0,25}(?:कस[ेंाी]|स्थिती|अवस्था|माहिती|कैस[ाीे]|हाल|हालत|स्थिति|जानकारी)", re.I)
_WHICH_CROP = re.compile(r"\b(?:which|what)\s+crop\b|\bwhat\s+(?:should|can|to)\b.{0,12}\b(?:grow|sow|plant)\b|कोणते\s+पीक|कौन\s?-?सी\s+फसल", re.I)


def crop(text: str) -> str | None:
    return next((c for c, words in _CROPS.items() if _has(text, words)), None)


def ascii_digits(text: str) -> str:
    return text.translate(_DIGITS)


def _has(text: str, words: str) -> bool:
    tokens = re.findall(r"[^\s,.!?;:।\"'()]+", text.lower())
    for w in words.split():
        if w.endswith("*"):
            if any(t.startswith(w[:-1]) for t in tokens):
                return True
        elif w in tokens:
            return True
    return False


def choice(step: str, text: str) -> str | None:
    return next((code for code, words in _CHOICES.get(step, []) if _has(text, words)), None)


def intent(text: str) -> str | None:
    found = next((code for code, words in _INTENTS if _has(text, words)), None)
    # "Should I water?" has no keyword of its own, but loses to damage and danger words.
    if found in (None, "do:weather") and is_watering_question(text):
        return "do:water"
    if found in (None, "do:menu"):
        if _WHICH_CROP.search(text):
            return "do:fert"
        if _STATUS.search(text):
            return "do:status"
    return found


def docket(text: str) -> str | None:
    """Docket numbers mix letters and digits; a plain sentence is not one."""
    t = ascii_digits(text)
    found = [w for w in re.findall(r"[A-Za-z0-9/-]{4,40}", t) if sum(c.isdigit() for c in w) >= 4]
    if found:
        return max(found, key=len)
    spoken = re.sub(r"[\s-]", "", t)
    return spoken if re.fullmatch(r"\d{4,40}", spoken) else None
