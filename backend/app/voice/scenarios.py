"""What the agent says first when a button on the app's Simulator screen is
tapped. "Real" services read the farm's live data. "Practice" services play a
danger that is not happening, and always say so."""
import uuid

from sqlalchemy.orm import Session

from app.bot import engine
from app.bot.text import LANGUAGES
from app.db.models import BotChat, Farm, User
from app.voice import messages

REAL = ("farm", "rain", "weather", "water", "price", "satellite", "leaf", "scheme")
DANGERS = ("heavy rain", "hail", "lightning", "flood", "wind")
PRACTICE = (*DANGERS, "damage_check", "claim_reminder")
SERVICES = REAL + PRACTICE

_BUTTON = {"farm": "do:status", "weather": "do:weather", "water": "do:water", "price": "do:price", "satellite": "do:sat", "scheme": "sch:pmfby"}
_T = {
    "hello": ("नमस्कार {name}. मी कृषीसारथीची AI सहाय्यक बोलत आहे.", "नमस्ते {name}. मैं कृषिसारथी की AI सहायक बोल रही हूँ.",
              "Hello {name}. This is KrushiSarthi's AI assistant."),
    "practice": ("ही सरावाची कॉल आहे.", "यह अभ्यास कॉल है.", "This is a practice call."),
    "rain": ("अंदाजानुसार उद्या {place} भागात पावसाची दाट शक्यता आहे, सुमारे {mm} मिमी. काढलेले पीक झाकून ठेवा. पाणी देण्याआधी मला विचारा.",
             "अनुमान के अनुसार कल {place} इलाके में बारिश की अच्छी संभावना है, लगभग {mm} मिमी. कटी फसल ढककर रखें. पानी देने से पहले मुझसे पूछें.",
             "Rain is likely tomorrow around {place}, about {mm} mm. Cover any harvested crop. Ask me before you water."),
    "maybe": ("उद्या {place} भागात पाऊस पडू शकतो, पण खात्री नाही: हवामान अंदाज एकमेकांशी जुळत नाहीत. काढलेले पीक झाकून ठेवा, आणि संध्याकाळी पुन्हा विचारा.",
              "कल {place} इलाके में बारिश हो सकती है, पर पक्का नहीं: मौसम के अनुमान आपस में मेल नहीं खाते. कटी फसल ढककर रखें, और शाम को फिर पूछें.",
              "It may rain tomorrow around {place}, but it is not certain: the forecasts do not agree. Keep harvested crop covered, and ask again this evening."),
    "no_rain": ("अंदाजानुसार उद्या {place} भागात पाऊस दिसत नाही. पाणी द्यावे का, ते पाहू का?",
                "अनुमान के अनुसार कल {place} इलाके में बारिश नहीं दिखती. पानी देना है या नहीं, देखें?",
                "The forecast shows no rain tomorrow around {place}. Shall I check if you should water?"),
}


def _say(key: str, lang: str, **v) -> str:
    return _T[key][LANGUAGES.index(lang)].format(**v)


async def build(db: Session, farm: Farm, lang: str, service: str) -> tuple[str, str, list]:
    """(line id, opening words, suggested answers)"""
    user = db.get(User, farm.user_id)
    practice = service in PRACTICE
    db.query(BotChat).filter(BotChat.user_id == user.id, BotChat.id.startswith("simcall:")).delete(synchronize_session=False)
    line = f"{'try' if practice else 'app'}:{uuid.uuid4()}"
    chat = BotChat(id=f"simcall:{line}", user_id=user.id, language=lang, step="", draft="{}", alerts_on=False)
    db.add(chat)
    db.commit()

    name = user.name or ""
    hello = _say("hello", lang, name=name).replace(" .", ".")
    if practice:
        if service in DANGERS:  # the drill text already says it is not a real warning
            text = messages.render("drill", lang, name=name, event=messages.event_name(service, lang))
            engine.opening(chat, "danger", event="")
            codes = ["safe"]
        else:
            first = messages.render(service, lang, name=name, hours=47)
            text = f"{_say('practice', lang)} {first}"
            engine.opening(chat, service, hours=47)
            codes = ["dmg:yes", "dmg:no"] if service == "damage_check" else ["docket", "later"]
        db.commit()
        hints = engine.for_speech([engine.Out("", engine._rows(chat, *codes))])["hints"]
        return line, text.replace(" .", "."), hints

    codes = ["do:status", "do:water", "do:weather", "do:price", "do:damage"]
    if service in _BUTTON:
        said = engine.for_speech(await engine.handle(db, chat.id, engine.In(data=_BUTTON[service])))
        body, hints = said["text"], said["hints"]
    elif service == "rain":
        hints = None
        w = await engine._weather_data(db, farm)
        rain = w["et0"]["rain_outlook"] if w else []
        place = (farm.location or farm.name).split(",")[0]
        if len(rain) < 2:
            body = engine.say("sorry", lang)
        elif rain[1]["level"] == "likely":
            body = _say("rain", lang, place=place, mm=max(1, round(rain[1]["mm"])))
        else:
            body = _say("maybe" if rain[1]["level"] == "possible" else "no_rain", lang, place=place)
    else:
        hints = None
        body = engine.last_leaf(db, chat)
    if not hints:
        hints = engine.for_speech([engine.Out("", engine._rows(chat, *codes))])["hints"]
    return line, f"{hello} {body}", hints
