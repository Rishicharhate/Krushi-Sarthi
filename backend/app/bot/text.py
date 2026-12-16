"""Every fixed sentence of the chat, in (Marathi, Hindi, English).
Marathi and Hindi need a check by a native speaker before real farmers use them."""
LANGUAGES = ("Marathi", "Hindi", "English")

T = {
    "hello": ("नमस्कार! मी कृषीसारथी, तुमच्या शेताचा AI मदतनीस. काही सोपे प्रश्न विचारते.",
              "नमस्ते! मैं कृषिसारथी, आपके खेत की AI सहायक हूँ. कुछ आसान सवाल पूछूँगी.",
              "Hello! I am KrushiSarthi, an AI helper for your farm. I will ask a few easy questions."),
    "crop?": ("तुम्ही कोणते पीक घेतले आहे?", "आपने कौन सी फसल लगाई है?", "Which crop are you growing?"),
    "crop_type?": ("पिकाचे नाव इंग्रजीत लिहा. उदा. Brinjal", "फसल का नाम अंग्रेज़ी में लिखें. जैसे Brinjal", "Type the crop name in English, for example Brinjal."),
    "place?": ("तुमचे शेत कुठे आहे? शेतात उभे राहून लोकेशन पाठवा, किंवा गावाचे नाव इंग्रजीत लिहा.",
               "आपका खेत कहाँ है? खेत में खड़े होकर लोकेशन भेजें, या गाँव का नाम अंग्रेज़ी में लिखें.",
               "Where is your farm? Stand in the field and send your location, or type your village name in English."),
    "place_btn": ("📍 माझे लोकेशन पाठवा", "📍 मेरी लोकेशन भेजें", "📍 Send my location"),
    "place_pick": ("यापैकी कोणते गाव?", "इनमें से कौन सा गाँव?", "Which of these is it?"),
    "place_none": ("हे गाव सापडले नाही. दुसरे स्पेलिंग लिहा, किंवा जवळचे मोठे गाव लिहा.",
                   "यह गाँव नहीं मिला. दूसरी स्पेलिंग लिखें, या पास का बड़ा गाँव लिखें.",
                   "I could not find that village. Try another spelling, or a bigger town nearby."),
    "place_far": ("हे ठिकाण भारतात नाही. कृपया शेताचे लोकेशन पाठवा.", "यह जगह भारत में नहीं है. कृपया खेत की लोकेशन भेजें.", "That place is not in India. Please send your farm's location."),
    "place_ok": ("ठिकाण मिळाले.", "जगह मिल गई.", "Got the place."),
    "place_centre": ("ठिकाण मिळाले. हे गावाचे मध्य आहे, शेत नाही. नंतर शेतातून लोकेशन पाठवा, म्हणजे माहिती अचूक होईल.",
                     "जगह मिल गई. यह गाँव का बीच है, खेत नहीं. बाद में खेत से लोकेशन भेजें, तो जानकारी सही होगी.",
                     "Got the place. This is the middle of the village, not your field. Send the location from your field later for better answers."),
    "state?": ("तुमचे राज्य कोणते? बाजारभावासाठी लागते.", "आपका राज्य कौन सा है? मंडी भाव के लिए चाहिए.", "Which state are you in? I need it for market prices."),
    "soil?": ("तुमची माती कशी आहे?", "आपकी मिट्टी कैसी है?", "What kind of soil do you have?"),
    "sown?": ("पेरणी किंवा लागवड कधी केली?", "बुवाई कब की थी?", "When did you sow or plant?"),
    "alerts?": ("गारपीट, वीज किंवा पूर असा सरकारी इशारा तुमच्या शेतासाठी आला, तर मी स्वतःहून मेसेज पाठवू का?",
                "ओले, बिजली या बाढ़ की सरकारी चेतावनी आपके खेत के लिए आए, तो क्या मैं खुद मैसेज भेजूँ?",
                "If an official warning for hail, lightning or flood covers your farm, may I message you first?"),
    "ready": ("झाले! तुमचे शेत जोडले आहे: {crop}, {place}.", "हो गया! आपका खेत जुड़ गया: {crop}, {place}.", "Done! Your farm is saved: {crop}, {place}."),
    "menu": ("काय पाहिजे? बटण दाबा, प्रश्न लिहा, किंवा पानाचा फोटो पाठवा.", "क्या चाहिए? बटन दबाएँ, सवाल लिखें, या पत्ते का फोटो भेजें.", "What do you need? Tap a button, type a question, or send a leaf photo."),
    "call_hello": ("नमस्कार, मी कृषीसारथीची AI सहाय्यक बोलत आहे. तुमच्या शेताबद्दल काय विचारायचे आहे?",
                   "नमस्ते, मैं कृषिसारथी की AI सहायक बोल रही हूँ. अपने खेत के बारे में क्या पूछना है?",
                   "Hello, this is KrushiSarthi's AI assistant. What would you like to ask about your farm?"),
    "call_more": ("आणखी काय विचारायचे आहे? शेताची माहिती, पाणी, हवामान, बाजारभाव, योजना किंवा पीक नुकसान?",
                  "और क्या पूछना है? खेत का हाल, पानी, मौसम, मंडी भाव, योजना या फसल नुकसान?",
                  "What else would you like to know? Your farm, water, weather, market price, schemes or crop damage?"),
    "near": ("{crop}: जवळचा बाजार {market}, सुमारे {km} किमी: १०० किलोला {price} रुपये, {date} रोजी.", "{crop}: पास की मंडी {market}, लगभग {km} किमी: 100 किलो का {price} रुपये, {date} को.", "{crop}: the nearest market with a price is {market}, about {km} km away: {price} rupees for 100 kilos, on {date}."),
    "near_more": ("{market} मध्ये {more} रुपये जास्त मिळतात, पण ते सुमारे {km} किमी दूर आहे.", "{market} में {more} रुपये ज़्यादा मिलते हैं, पर वह लगभग {km} किमी दूर है.", "{market} pays {more} rupees more, but is about {km} km away."),
    "near_best": ("150 किमीमध्ये हाच सर्वाधिक भाव आहे.", "150 किमी में यही सबसे ज़्यादा भाव है.", "No market within 150 km pays more."),
    "near_far": ("जवळपास कोणत्याही बाजाराने भाव कळवलेला नाही.", "आस-पास किसी मंडी ने भाव नहीं बताया है.", "No closer market has reported a price."),
    "near_note": ("वाहतूक खर्च यात नाही. निघण्यापूर्वी फोन करा.", "ढुलाई खर्च इसमें नहीं है. निकलने से पहले फोन करें.", "Transport cost is not included. Call before you go."),
    "near_list": ("{crop}: जवळचे बाजार (१०० किलो):\n{rows}", "{crop}: पास की मंडियाँ (100 किलो):\n{rows}", "{crop}: markets near you (100 kg):\n{rows}"),
    "km": ("{km} किमी", "{km} किमी", "{km} km"),
    "call_price": ("{crop}: {state} मध्ये सर्वाधिक भाव {market} येथे आहे: १०० किलोला {price} रुपये, {date} रोजी. {next}वाहतूक खर्च यात नाही. निघण्यापूर्वी बाजार समितीला फोन करा.",
                   "{crop} का {state} में सबसे ज़्यादा भाव {market} में है: 100 किलो का {price} रुपये, {date} को. {next}ढुलाई खर्च इसमें नहीं है. निकलने से पहले मंडी में फोन करें.",
                   "The highest {crop} price in {state} is at {market}: {price} rupees for 100 kilos, on {date}. {next}Transport cost is not included. Call the market before you leave."),
    "call_price2": ("त्यानंतर {market}: {price} रुपये. ", "उसके बाद {market}: {price} रुपये. ", "Next is {market}: {price} rupees. "),
    "call_pmfby": ("पंतप्रधान पीक विमा योजनेत शेतकरी थोडाच हप्ता भरतो: खरीप अन्नधान्य आणि तेलबियांसाठी साधारण 2 टक्के, रब्बीसाठी दीड टक्के, नगदी आणि फळपिकांसाठी 5 टक्के. बाकी हप्ता सरकार भरते. तुमच्या जिल्ह्यातील दर आणि शेवटची तारीख नक्की तपासा. नुकसान झाले तर 14447 वर फोन करा.",
                   "प्रधानमंत्री फसल बीमा योजना में किसान थोड़ा ही प्रीमियम देता है: खरीफ अनाज और तिलहन के लिए लगभग 2 प्रतिशत, रबी के लिए डेढ़ प्रतिशत, नकदी और बागवानी फसलों के लिए 5 प्रतिशत. बाकी सरकार देती है. अपने जिले की दर और आखिरी तारीख ज़रूर देखें. नुकसान हो तो 14447 पर फोन करें.",
                   "In the PM crop insurance scheme, the farmer pays only a small share: about 2 percent for Kharif food and oilseed crops, 1.5 percent for Rabi, and 5 percent for commercial and fruit crops. The government pays the rest. Check the rate and last date for your district. If your crop is damaged, call 14447."),
    "last_leaf": ("{date} रोजी तुम्ही पाठवलेल्या पानाच्या फोटोत {name} दिसले. आता नवीन डाग दिसत आहेत का? औषधाआधी कृषी विज्ञान केंद्राला विचारा.",
             "{date} को आपके भेजे पत्ते के फोटो में {name} दिखा. क्या अब नए धब्बे दिख रहे हैं? दवा से पहले कृषि विज्ञान केंद्र से पूछें.",
             "Your leaf photo from {date} showed {name}. Do you see new spots now? Ask your Krishi Vigyan Kendra before using any medicine."),
    "no_leaf": ("अजून तुम्ही पानाचा फोटो पाठवलेला नाही. ॲपमध्ये एका पानाचा फोटो काढा, मी तपासून सांगेन.",
                "आपने अभी तक पत्ते का फोटो नहीं भेजा है. ऐप में एक पत्ते का फोटो लें, मैं जाँचकर बताऊँगी.",
                "You have not sent a leaf photo yet. Take one in the app and I will check it."),
    "farm_is": ("तुमचे शेत: {place}, पीक {crop}. {size}{soil}{age}", "आपका खेत: {place}, फसल {crop}. {size}{soil}{age}", "Your farm: {place}, growing {crop}. {size}{soil}{age}"),
    "farm_size": ("क्षेत्र {n} {unit}. ", "रकबा {n} {unit}. ", "Area {n} {unit}. "),
    "farm_soil": ("माती {soil}. ", "मिट्टी {soil}. ", "Soil type {soil}. "),
    "farm_age": ("पेरणीला {days} दिवस झाले.", "बुवाई को {days} दिन हुए.", "Sown {days} days ago."),
    "farm_now": ("आत्ता {t}°C. {rain}", "अभी {t}°C. {rain}", "Now {t}°C. {rain}"),
    "rain3_none": ("पुढील 3 दिवस पाऊस दिसत नाही.", "अगले 3 दिन बारिश नहीं दिखती.", "No rain is expected for 3 days."),
    "rain3_possible": ("पुढील 3 दिवसांत पाऊस पडू शकतो, पण खात्री नाही.", "अगले 3 दिन में बारिश हो सकती है, पर पक्का नहीं.", "Rain is possible in the next 3 days, but not certain."),
    "rain3_likely": ("पुढील 3 दिवसांत पावसाची दाट शक्यता, सुमारे {mm} मिमी.", "अगले 3 दिन में बारिश की अच्छी संभावना, लगभग {mm} मिमी.", "Rain is likely in the next 3 days, about {mm} mm."),
    "farm_sat": ("उपग्रह चित्रात {level}.", "उपग्रह तस्वीर में {level}.", "From the satellite: {level}."),
    "farm_price": ("{crop}: {state} मध्ये सर्वाधिक भाव {market}, १०० किलोला {price} रुपये.", "{crop}: {state} में सबसे ज़्यादा भाव {market}, 100 किलो का {price} रुपये.", "Best {crop} price in {state}: {market}, {price} rupees for 100 kilos."),
    "farm_ask_call": ("पाणी द्यावे का, ते पाहू का?", "पानी देना है या नहीं, देखें?", "Shall I check if you should water?"),
    "farm_ask": ("पाणी द्यावे का, हे सांगू का? माती कशी आहे ते मला सांगा.", "क्या बताऊँ कि पानी देना है या नहीं? मुझे मिट्टी का हाल बताएँ.", "Shall I check if you should water? Then tell me how the soil feels."),
    "fert": ("खत किंवा कोणते पीक घ्यावे, यासाठी मृदा आरोग्य पत्रिकेतील नत्र, स्फुरद, पालाश आणि पीएच हे आकडे लागतात. ॲपमध्ये Recommend उघडून ते भरा. आकडे नसतील तर मी अंदाज सांगणार नाही. आधी माती तपासून घ्या.",
             "खाद या कौन सी फसल लें, इसके लिए मृदा स्वास्थ्य कार्ड के नाइट्रोजन, फॉस्फोरस, पोटाश और पीएच के आंकड़े चाहिए. ऐप में Recommend खोलकर भरें. आंकड़े नहीं हैं तो मैं अंदाज़ा नहीं लगाऊँगी. पहले मिट्टी जाँच कराएँ.",
             "Advice on fertiliser, or on which crop to grow, needs the nitrogen, phosphorus, potassium and pH numbers from your Soil Health Card. Open Recommend in the app and enter them. Without those numbers I will not guess. Get your soil tested first."),
    "wait": ("तपासत आहे…", "देख रही हूँ…", "Checking…"),
    "sorry": ("आत्ता माहिती मिळाली नाही. थोड्या वेळाने पुन्हा विचारा.", "अभी जानकारी नहीं मिली. थोड़ी देर बाद फिर पूछें.", "I could not get the information right now. Please ask again in a little while."),
    "huh": ("मला ते समजले नाही.", "मुझे यह समझ नहीं आया.", "I did not understand that."),
    "irrigate": ("आज पाणी द्या. माती कोरडी आहे आणि पुढील ३ दिवसांचा पाऊस ({rain} मिमी) पुरणार नाही.",
                 "आज पानी दें. मिट्टी सूखी है और अगले 3 दिन की बारिश ({rain} मिमी) काफी नहीं होगी.",
                 "Water today. The soil is dry, and the rain forecast for 3 days ({rain} mm) will not be enough."),
    "hold": ("थांबा, आज पाणी देऊ नका. पुढील ३ दिवस मातीत पुरेसे पाणी असावे. पावसाचा अंदाज: {rain} मिमी.",
             "रुकें, आज पानी न दें. अगले 3 दिन मिट्टी में काफी पानी रहना चाहिए. बारिश का अनुमान: {rain} मिमी.",
             "Wait, do not water today. The soil should have enough water for 3 days. Rain forecast: {rain} mm."),
    "feel?": ("तुमच्या मातीत सेन्सर नाही, म्हणून तुमचे मत लागेल. ४ इंच खोदा. माती ओली, मध्यम की कोरडी?",
              "आपकी मिट्टी में सेंसर नहीं है, इसलिए आपकी राय चाहिए. 4 इंच खोदें. मिट्टी गीली है, मध्यम या सूखी?",
              "There is no sensor in your soil, so I need your help. Dig 4 inches down. Is it wet, medium or dry?"),
    "watered": ("ठीक आहे, आज पाणी दिले असे लिहून ठेवले.", "ठीक है, आज पानी दिया, यह लिख लिया.", "Okay, I noted that you watered today."),
    "weather": ("आत्ता {t}°C, हवेत ओलावा {h}%, वारा {w} किमी/तास.\nपावसाचा अंदाज: {days}.",
                "अभी {t}°C, हवा में नमी {h}%, हवा {w} किमी/घंटा.\nबारिश का अनुमान: {days}.",
                "Now {t}°C, humidity {h}%, wind {w} km/h.\nRain forecast: {days}."),
    "price": ("{crop}: {state} मधील सर्वाधिक भाव (१०० किलो):\n{rows}\nवाहतूक खर्च धरलेला नाही. निघण्यापूर्वी बाजार समितीला फोन करा.",
              "{crop}: {state} में सबसे ज़्यादा भाव (100 किलो):\n{rows}\nढुलाई खर्च शामिल नहीं है. निकलने से पहले मंडी में फोन करें.",
              "{crop}: highest prices in {state} (100 kg):\n{rows}\nTransport cost is not included. Call the market before you leave."),
    "price_none": ("{crop} साठी {state} मध्ये आज भाव नोंदवलेला नाही.", "{crop} का {state} में आज कोई भाव दर्ज नहीं है.", "No {crop} price is reported in {state} today."),
    "sat": ("{date}च्या उपग्रह चित्रात: {level} (हिरवळ {ndvi}).", "{date} की उपग्रह तस्वीर में: {level} (हरियाली {ndvi}).", "Satellite picture of {date}: {level} (greenness {ndvi})."),
    "sat_drop": ("आधीपेक्षा हिरवळ कमी झाली आहे. पीक पक्व होत नसेल तर शेतात जाऊन पाहा.",
                 "पहले से हरियाली कम हुई है. फसल पक नहीं रही तो खेत में जाकर देखें.",
                 "It is less green than before. If the crop is not ripening, go and look at the field."),
    "sat_wait": ("तुमच्या शेताचे चित्र आणत आहे. एक-दोन मिनिटांनी पुन्हा विचारा.", "आपके खेत की तस्वीर ला रही हूँ. एक-दो मिनट बाद फिर पूछें.", "I am fetching the picture of your field. Ask again in a minute or two."),
    "sat_none": ("ढगांमुळे उपग्रहाला शेत दिसले नाही. अंदाज सांगणार नाही.", "बादलों की वजह से उपग्रह को खेत नहीं दिखा. मैं अंदाज़ा नहीं लगाऊँगी.", "Clouds hid your field from the satellite. I will not guess."),
    "leaf?": ("एका पानाचा फोटो पाठवा. उजेडात, जवळून, पान पूर्ण दिसेल असा.", "एक पत्ते का फोटो भेजें. रोशनी में, पास से, पूरा पत्ता दिखे.", "Send a photo of one leaf: good light, close up, the whole leaf in view."),
    "leaf_bad": ("हा फोटो नीट दिसत नाही. उजेडात, हात न हलवता पुन्हा काढा.", "यह फोटो साफ नहीं है. रोशनी में, हाथ हिलाए बिना फिर खींचें.", "I cannot read this photo. Take it again in good light, with a steady hand."),
    "leaf_crop": ("मला अजून {crop} चे रोग ओळखता येत नाहीत. मी अंदाज सांगणार नाही. हा फोटो कृषी विज्ञान केंद्राला दाखवा.",
                  "मैं अभी {crop} के रोग नहीं पहचान सकती. मैं अंदाज़ा नहीं लगाऊँगी. यह फोटो कृषि विज्ञान केंद्र को दिखाएँ.",
                  "I cannot recognise {crop} diseases yet, and I will not guess. Please show this photo to your Krishi Vigyan Kendra."),
    "leaf_other": ("हे पान {crop} चे वाटत नाही, म्हणून मी रोग सांगणार नाही. एकाच पानाचा, जवळून दुसरा फोटो पाठवा.",
                   "यह पत्ता {crop} का नहीं लगता, इसलिए मैं रोग नहीं बताऊँगी. एक ही पत्ते का, पास से दूसरा फोटो भेजें.",
                   "This does not look like a {crop} leaf, so I will not name a disease. Send another close photo of one leaf."),
    "leaf_fine": ("पान निरोगी दिसते. आठवड्यातून एकदा पाहत राहा.", "पत्ता स्वस्थ लगता है. हफ्ते में एक बार देखते रहें.", "The leaf looks healthy. Keep checking once a week."),
    "leaf_fine_maybe": ("पान निरोगी वाटते, पण खात्री नाही. डाग दिसले तर दुसरा फोटो पाठवा.", "पत्ता स्वस्थ लगता है, पर पक्का नहीं. धब्बे दिखें तो दूसरा फोटो भेजें.", "The leaf seems healthy, but I am not certain. If you see spots, send another photo."),
    "leaf_high": ("हे {name} दिसते.", "यह {name} लगता है.", "This looks like {name}."),
    "leaf_medium": ("हे बहुधा {name} आहे, पण खात्री नाही. फवारणीआधी लक्षणे जुळतात का पाहा.", "यह शायद {name} है, पर पक्का नहीं. छिड़काव से पहले लक्षण मिलाएँ.", "This is likely {name}, but not certain. Compare the signs before you spray."),
    "leaf_low": ("मला खात्री नाही. कदाचित {name}. दुसरा फोटो पाठवा किंवा तज्ञांना विचारा.", "मुझे पक्का नहीं है. शायद {name}. दूसरा फोटो भेजें या विशेषज्ञ से पूछें.", "I am not sure. Possibly {name}. Send another photo, or ask an expert."),
    "leaf_kvk": ("कोणते औषध आणि किती, हे कृषी विज्ञान केंद्राला विचारा.", "कौन सी दवा और कितनी, यह कृषि विज्ञान केंद्र से पूछें.", "Ask your Krishi Vigyan Kendra which medicine to use and how much."),
    "expert": ("हा औषधाचा किंवा धोक्याचा विषय आहे. आधी कृषी विज्ञान केंद्राच्या तज्ञांना विचारा.", "यह दवा या जोखिम की बात है. पहले कृषि विज्ञान केंद्र के विशेषज्ञ से पूछें.", "This is about chemicals or a risky step. Please ask your Krishi Vigyan Kendra expert first."),
    "scheme?": ("कशासाठी मदत हवी आहे? निवडा किंवा लिहा.", "किस काम के लिए मदद चाहिए? चुनें या लिखें.", "What do you need help with? Choose one, or type it."),
    "scheme_note": ("अर्ज करण्याआधी अधिकृत वेबसाइटवर नियम तपासा.", "आवेदन से पहले सरकारी वेबसाइट पर नियम देखें.", "Check the rules on the official website before you apply."),
    "cause?": ("नुकसान कशामुळे झाले?", "नुकसान किससे हुआ?", "What caused the damage?"),
    "when?": ("हे कधी झाले?", "यह कब हुआ?", "When did it happen?"),
    "claim": ("कळवण्यासाठी सुमारे {hours} तास उरले आहेत.", "बताने के लिए लगभग {hours} घंटे बचे हैं.", "About {hours} hours are left to report it."),
    "claim_late": ("नेहमीचे ७२ तास संपले असतील. तरीही आजच फोन करा.", "आम तौर के 72 घंटे शायद निकल गए हैं. फिर भी आज ही फोन करें.", "The usual 72 hours may be over. Call today anyway."),
    "claim_how": ("विमा असेल तर आत्ता 14447 वर फोन करा किंवा Crop Insurance ॲप वापरा.\n• लोकेशन चालू ठेवून फोटो काढा\n• शेत साफ करू नका\n• डॉकेट नंबर जपून ठेवा\nमी तुमच्यासाठी दावा केलेला नाही. मी फक्त आठवण करून देईन. नंबर मिळाला की इथे पाठवा.",
                  "बीमा हो तो अभी 14447 पर फोन करें या Crop Insurance ऐप इस्तेमाल करें.\n• लोकेशन चालू रखकर फोटो लें\n• खेत साफ न करें\n• डॉकेट नंबर संभालकर रखें\nमैंने आपके लिए दावा नहीं किया है. मैं सिर्फ याद दिलाऊँगी. नंबर मिले तो यहाँ भेजें.",
                  "If you are insured, call 14447 now or use the Crop Insurance app.\n• Take photos with location on\n• Do not clear the field\n• Keep the docket number\nI have NOT filed a claim for you. I will only remind you. Send me the number when you get it."),
    "docket?": ("डॉकेट नंबर लिहून पाठवा.", "डॉकेट नंबर लिखकर भेजें.", "Please send the docket number."),
    "docket_ok": ("डॉकेट नंबर {n} जतन केला. आता आठवण करणार नाही.", "डॉकेट नंबर {n} सहेज लिया. अब याद नहीं दिलाऊँगी.", "Saved docket number {n}. I will stop reminding you."),
    "docket_none": ("कोणतीही नुकसान नोंद उघडी नाही.", "कोई नुकसान दर्ज नहीं है.", "There is no open damage report."),
    "danger": ("⚠️ तुमच्या शेताच्या भागासाठी सरकारी इशारा: {event}.\nसुरक्षित असेल तरच पीक झाका. विजा चमकत असतील तर लगेच शेतातून निघा. धोका असेल तर 112 वर फोन करा.",
               "⚠️ आपके खेत के इलाके के लिए सरकारी चेतावनी: {event}.\nसुरक्षित हो तभी फसल ढकें. बिजली चमके तो तुरंत खेत से निकलें. खतरा हो तो 112 पर फोन करें.",
               "⚠️ Official warning for your farm area: {event}.\nCover your crop only if it is safe. If there is lightning, leave the field at once. In danger, call 112."),
    "danger_ok": ("छान. काळजी घ्या. उद्या सकाळी मी पिकाबद्दल विचारेन.", "अच्छा. ध्यान रखें. कल सुबह मैं फसल के बारे में पूछूँगी.", "Good. Take care. I will ask about your crop tomorrow morning."),
    "help112": ("आधी सुरक्षित जागी जा आणि 112 वर फोन करा.", "पहले सुरक्षित जगह जाएँ और 112 पर फोन करें.", "Move to a safe place first, and call 112."),
    "dmg_ask": ("कालच्या हवामानामुळे तुमच्या पिकाचे नुकसान झाले का?", "क्या कल के मौसम से आपकी फसल को नुकसान हुआ?", "Did yesterday's weather damage your crop?"),
    "dmg_no": ("छान! काही दिसले तर मला सांगा.", "अच्छी बात है! कुछ दिखे तो मुझे बताएँ.", "Good to hear! Tell me if you notice anything."),
    "remind": ("⏰ पीक नुकसान कळवण्यासाठी सुमारे {hours} तास उरले आहेत. विमा असेल तर 14447 वर फोन करा. तुम्ही नोंद केली का?",
               "⏰ फसल नुकसान बताने के लिए लगभग {hours} घंटे बचे हैं. बीमा हो तो 14447 पर फोन करें. क्या आपने बता दिया?",
               "⏰ About {hours} hours are left to report your crop damage. If you are insured, call 14447. Have you reported it?"),
    "settings": ("पीक: {crop}\nठिकाण: {place}\nइशारे: {alerts}", "फसल: {crop}\nजगह: {place}\nचेतावनी: {alerts}", "Crop: {crop}\nPlace: {place}\nWarnings: {alerts}"),
    "alerts_on": ("ठीक आहे. तुमच्या शेतासाठी इशारा आला तर मी मेसेज पाठवेन.", "ठीक है. आपके खेत के लिए चेतावनी आई तो मैं मैसेज भेजूँगी.", "Okay. I will message you when a warning covers your farm."),
    "alerts_off": ("ठीक आहे. मी स्वतःहून मेसेज किंवा कॉल करणार नाही.", "ठीक है. मैं खुद से मैसेज या कॉल नहीं करूँगी.", "Okay. I will not message or call you first."),
    "delete?": ("तुमचे शेत, फोटो आणि नोंदी कायमच्या पुसायच्या का?", "क्या आपका खेत, फोटो और रिकॉर्ड हमेशा के लिए मिटा दूँ?", "Delete your farm, photos and records for good?"),
    "deleted": ("सर्व माहिती पुसली. पुन्हा सुरू करण्यासाठी /start लिहा.", "सारी जानकारी मिटा दी. फिर शुरू करने के लिए /start लिखें.", "Everything is deleted. Send /start to begin again."),
}

# button label by its data
B = {
    "do:water": ("💧 पाणी द्यावे का?", "💧 पानी दूँ क्या?", "💧 Should I water?"),
    "do:leaf": ("🍃 पान तपासा", "🍃 पत्ता जाँचें", "🍃 Check a leaf"),
    "do:weather": ("🌦 हवामान", "🌦 मौसम", "🌦 Weather"),
    "do:price": ("💰 बाजारभाव", "💰 मंडी भाव", "💰 Market price"),
    "do:sat": ("🛰 वरून शेत", "🛰 ऊपर से खेत", "🛰 Field from above"),
    "do:scheme": ("📋 योजना", "📋 योजना", "📋 Schemes"),
    "do:damage": ("🌩 पीक नुकसान", "🌩 फसल नुकसान", "🌩 Crop damage"),
    "do:settings": ("⚙️ सेटिंग", "⚙️ सेटिंग", "⚙️ Settings"),
    "do:status": ("🌾 माझे शेत कसे आहे?", "🌾 मेरा खेत कैसा है?", "🌾 How is my farm?"),
    "do:menu": ("☰ मेनू", "☰ मेन्यू", "☰ Menu"),
    "crop:Onion": ("कांदा", "प्याज", "Onion"), "crop:Tomato": ("टोमॅटो", "टमाटर", "Tomato"),
    "crop:Cotton": ("कापूस", "कपास", "Cotton"), "crop:Soybean": ("सोयाबीन", "सोयाबीन", "Soybean"),
    "crop:Wheat": ("गहू", "गेहूँ", "Wheat"), "crop:Rice": ("भात", "धान", "Rice"),
    "crop:Maize": ("मका", "मक्का", "Maize"), "crop:Chickpea": ("हरभरा", "चना", "Chickpea"),
    "crop:Groundnut": ("भुईमूग", "मूँगफली", "Groundnut"), "crop:Potato": ("बटाटा", "आलू", "Potato"),
    "crop:other": ("दुसरे पीक", "दूसरी फसल", "Another crop"),
    "state:Maharashtra": ("महाराष्ट्र", "महाराष्ट्र", "Maharashtra"), "state:Gujarat": ("गुजरात", "गुजरात", "Gujarat"),
    "state:Madhya Pradesh": ("मध्य प्रदेश", "मध्य प्रदेश", "Madhya Pradesh"), "state:Karnataka": ("कर्नाटक", "कर्नाटक", "Karnataka"),
    "state:Telangana": ("तेलंगणा", "तेलंगाना", "Telangana"), "state:other": ("दुसरे राज्य", "दूसरा राज्य", "Another state"),
    "soil:Black": ("काळी", "काली", "Black"), "soil:Red": ("लाल", "लाल", "Red"), "soil:Sandy": ("वालुकामय", "रेतीली", "Sandy"),
    "soil:Alluvial": ("गाळाची", "जलोढ़", "Alluvial"), "soil:Black (Regur)": ("काळी", "काली", "Black"), "soil:Clay": ("चिकणमाती", "चिकनी", "Clay"),
    "soil:Laterite": ("जांभी", "लेटराइट", "Laterite"), "soil:Desert (Arid)": ("वाळवंटी", "रेगिस्तानी", "Desert"), "soil:Mountain": ("डोंगराळ", "पहाड़ी", "Mountain"),
    "soil:Loam": ("पोयटा", "दोमट", "Loam"), "soil:none": ("माहीत नाही", "पता नहीं", "Not sure"),
    "sown:7": ("२ आठवड्यांत", "2 हफ्ते के अंदर", "Within 2 weeks"), "sown:30": ("१ महिना झाला", "1 महीना हुआ", "About 1 month ago"),
    "sown:60": ("२ महिने झाले", "2 महीने हुए", "About 2 months ago"), "sown:100": ("३ महिन्यांपेक्षा जास्त", "3 महीने से ज़्यादा", "Over 3 months ago"),
    "sown:none": ("माहीत नाही", "पता नहीं", "Not sure"),
    "alerts:on": ("होय, कळवा", "हाँ, बताएँ", "Yes, tell me"), "alerts:off": ("नको", "नहीं", "No"),
    "feel:wet": ("ओली", "गीली", "Wet"), "feel:medium": ("मध्यम", "मध्यम", "Medium"), "feel:dry": ("कोरडी", "सूखी", "Dry"),
    "watered": ("✅ आज पाणी दिले", "✅ आज पानी दिया", "✅ I watered today"),
    "cause:hail": ("गारपीट", "ओले", "Hail"), "cause:flood": ("पूर / पाणी साचले", "बाढ़ / जलभराव", "Flood"),
    "cause:wild animal": ("जंगली प्राणी", "जंगली जानवर", "Wild animals"), "cause:after harvest": ("काढणीनंतर", "कटाई के बाद", "After harvest"),
    "cause:landslide": ("भूस्खलन", "भूस्खलन", "Landslide"), "cause:other": ("दुसरे कारण", "दूसरा कारण", "Something else"),
    "when:3": ("आज", "आज", "Today"), "when:24": ("काल", "कल", "Yesterday"), "when:48": ("२ दिवसांपूर्वी", "2 दिन पहले", "2 days ago"),
    "when:80": ("त्याआधी", "उससे पहले", "Before that"),
    "dmg:yes": ("होय, नुकसान झाले", "हाँ, नुकसान हुआ", "Yes, it did"), "dmg:no": ("नाही, ठीक आहे", "नहीं, ठीक है", "No, it is fine"),
    "safe": ("👍 समजले", "👍 समझ गया", "👍 Understood"),
    "docket": ("डॉकेट नंबर आहे", "डॉकेट नंबर है", "I have the docket number"), "later": ("अजून नाही", "अभी नहीं", "Not yet"),
    "farm:change": ("शेत बदला", "खेत बदलें", "Change farm"), "lang:ask": ("भाषा", "भाषा", "Language"),
    "del:ask": ("माझी माहिती पुसा", "मेरी जानकारी मिटाएँ", "Delete my data"), "del:yes": ("होय, पुसा", "हाँ, मिटाएँ", "Yes, delete"),
    "sch:pmfby": ("पीक विमा", "फसल बीमा", "Crop insurance"), "sch:pm-kisan": ("दरवर्षी पैसे", "हर साल पैसे", "Yearly money"),
    "sch:kcc": ("कर्ज", "कर्ज", "Loan"), "sch:pmksy": ("ठिबक सिंचन", "ड्रिप सिंचाई", "Drip irrigation"),
    "sch:soil-health-card": ("माती तपासणी", "मिट्टी जाँच", "Soil test"), "sch:e-nam": ("ऑनलाइन विक्री", "ऑनलाइन बिक्री", "Sell online"),
}
LEVELS = {
    "Poor": ("खूप कमी हिरवळ, मोकळे किंवा नुकतेच पेरलेले शेत असू शकते", "बहुत कम हरियाली, खाली या नया बोया खेत हो सकता है", "very little green, maybe bare or newly sown"),
    "Moderate": ("थोडी हिरवळ", "थोड़ी हरियाली", "a little green"),
    "Good": ("चांगली हिरवळ", "अच्छी हरियाली", "good green cover"),
    "Healthy": ("दाट हिरवळ", "घनी हरियाली", "thick green cover"),
}
YES_NO = {True: ("चालू", "चालू", "on"), False: ("बंद", "बंद", "off")}


def say(key: str, lang: str, **v) -> str:
    return T[key][LANGUAGES.index(lang)].format(**v)


def label(data: str, lang: str) -> str:
    return B[data][LANGUAGES.index(lang)]


def crop_name(crop: str, lang: str) -> str:
    return B.get(f"crop:{crop.strip().title()}", (crop,) * 3)[LANGUAGES.index(lang)]


def state_name(state: str, lang: str) -> str:
    return B.get(f"state:{state}", (state,) * 3)[LANGUAGES.index(lang)]


_MONTHS = (
    "जानेवारी फेब्रुवारी मार्च एप्रिल मे जून जुलै ऑगस्ट सप्टेंबर ऑक्टोबर नोव्हेंबर डिसेंबर".split(),
    "जनवरी फ़रवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर".split(),
    "January February March April May June July August September October November December".split(),
)


def day_name(iso: str, lang: str) -> str:
    """2026-12-15 -> 15 डिसेंबर. Anything else is returned unchanged."""
    try:
        _, m, d = iso[:10].split("-")
        return f"{int(d)} {_MONTHS[LANGUAGES.index(lang)][int(m) - 1]}"
    except (ValueError, IndexError):
        return iso

RAIN_WORDS = {
    "none": ("पाऊस नाही", "बारिश नहीं", "no rain"),
    "possible": ("पाऊस शक्य, खात्री नाही", "बारिश संभव, पक्का नहीं", "rain possible, not certain"),
    "likely": ("पावसाची दाट शक्यता, सुमारे {mm} मिमी", "बारिश की अच्छी संभावना, लगभग {mm} मिमी", "rain likely, about {mm} mm"),
}


def rain_words(day: dict, lang: str) -> str:
    return RAIN_WORDS[day["level"]][LANGUAGES.index(lang)].format(mm=max(1, round(day["mm"])))
