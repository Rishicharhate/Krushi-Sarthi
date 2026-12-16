"""Opening line of each call. Fixed text, never LLM-written: a danger warning
must not change wording or invent facts. Marathi/Hindi need a native check."""

LANGUAGES = ("Marathi", "Hindi", "English")

_T = {
    "danger": {
        "Marathi": "नमस्कार {name}. मी कृषीसारथीची AI सहाय्यक बोलत आहे. तुमच्या शेताच्या भागासाठी सरकारी इशारा आहे: {event}. सुरक्षित असेल तरच पीक झाका, आणि विजा चमकत असतील तर शेतात थांबू नका.",
        "Hindi": "नमस्ते {name}. मैं कृषिसारथी की AI सहायक बोल रही हूँ. आपके खेत के इलाके के लिए सरकारी चेतावनी है: {event}. सुरक्षित हो तभी फसल ढकें, और बिजली चमके तो खेत में न रुकें.",
        "English": "Hello {name}. This is KrushiSarthi's AI assistant. There is an official warning for your farm area: {event}. Cover your crop only if it is safe, and leave the field if there is lightning.",
    },
    # Demo button only: must never sound like a real government warning.
    "drill": {
        "Marathi": "नमस्कार {name}. मी कृषीसारथीची AI सहाय्यक बोलत आहे. ही फक्त चाचणी आहे, खरा इशारा नाही. समजा तुमच्या भागात {event} येणार आहे. तुमचे पीक सुरक्षित आहे का?",
        "Hindi": "नमस्ते {name}. मैं कृषिसारथी की AI सहायक बोल रही हूँ. यह सिर्फ टेस्ट है, असली चेतावनी नहीं. मान लीजिए आपके इलाके में {event} आने वाला है. क्या आपकी फसल सुरक्षित है?",
        "English": "Hello {name}. This is KrushiSarthi's AI assistant. This is only a drill, not a real warning. Suppose {event} is coming to your area. Is your crop safe?",
    },
    "damage_check": {
        "Marathi": "नमस्कार {name}. मी कृषीसारथीची AI सहाय्यक बोलत आहे. कालच्या हवामानामुळे तुमच्या पिकाचे काही नुकसान झाले आहे का?",
        "Hindi": "नमस्ते {name}. मैं कृषिसारथी की AI सहायक बोल रही हूँ. क्या कल के मौसम से आपकी फसल को कोई नुकसान हुआ है?",
        "English": "Hello {name}. This is KrushiSarthi's AI assistant. Did yesterday's weather damage your crop?",
    },
    "claim_reminder": {
        "Marathi": "नमस्कार {name}. मी कृषीसारथीची AI सहाय्यक बोलत आहे. पीक नुकसान कळवण्यासाठी सुमारे {hours} तास उरले आहेत. विमा असेल तर कृपया 14447 वर कॉल करा. तुम्ही नोंद केली आहे का?",
        "Hindi": "नमस्ते {name}. मैं कृषिसारथी की AI सहायक बोल रही हूँ. फसल नुकसान बताने के लिए लगभग {hours} घंटे बचे हैं. बीमा हो तो कृपया 14447 पर कॉल करें. क्या आपने सूचना दे दी है?",
        "English": "Hello {name}. This is KrushiSarthi's AI assistant. About {hours} hours are left to report your crop damage. If you are insured, please call 14447. Have you reported it?",
    },
    "test": {
        "Marathi": "नमस्कार {name}. मी कृषीसारथीची AI सहाय्यक बोलत आहे. ही चाचणी कॉल आहे. तुमच्या शेताबद्दल काय विचारायचे आहे?",
        "Hindi": "नमस्ते {name}. मैं कृषिसारथी की AI सहायक बोल रही हूँ. यह टेस्ट कॉल है. अपने खेत के बारे में क्या पूछना है?",
        "English": "Hello {name}. This is KrushiSarthi's AI assistant. This is a test call. What would you like to ask about your farm?",
    },
}

_EVENTS = {
    "hail": ("गारपीट", "ओलावृष्टि", "hail"),
    "lightning": ("विजांसह वादळ", "बिजली के साथ तूफान", "a thunderstorm with lightning"),
    "cyclone": ("चक्रीवादळ", "चक्रवात", "a cyclone"),
    "flood": ("पूर", "बाढ़", "a flood"),
    "heavy rain": ("मुसळधार पाऊस", "भारी बारिश", "heavy rain"),
    "wind": ("जोरदार वारा", "तेज हवा", "strong wind"),
    "heat": ("उष्णतेची लाट", "लू", "a heat wave"),
    "cold": ("थंडीची लाट", "शीत लहर", "a cold wave"),
}


def event_name(kind: str, language: str) -> str:
    return _EVENTS[kind][LANGUAGES.index(language)]


def render(kind: str, language: str, **values) -> str:
    return _T[kind][language].format(**values)
