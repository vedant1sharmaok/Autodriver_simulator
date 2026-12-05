/**
 * Authentic Delhi Hindi & Hinglish Passenger Dialogue Library.
 *
 * Preserves all 20 mandatory Devanagari passenger lines and all contextual
 * fare-bargaining, wrong-direction, dangerous-driving, and accident scripts
 * character-for-character, plus expanded Hinglish/Hindi situational dialogues
 * for traffic congestion, delays, smooth driving praise, destination drop-off,
 * Delhi landmarks, street bystanders, and Delhi Traffic Police interactions.
 *
 * Emotion Profiles:
 *   'angry' | 'frustrated' | 'sarcastic' | 'panicked' | 'calm' | 'normal'
 */

export const DIALOGUE_CATEGORIES = Object.freeze({
  DANGEROUS_DRIVING: 'DANGEROUS_DRIVING',
  EXCESSIVE_SPEED: 'EXCESSIVE_SPEED',
  HARSH_BRAKE: 'HARSH_BRAKE',
  WRONG_ROUTE: 'WRONG_ROUTE',
  ACCIDENT: 'ACCIDENT',
  FARE_INQUIRY: 'FARE_INQUIRY',
  FARE_BARGAIN_HIGH: 'FARE_BARGAIN_HIGH',
  FARE_BARGAIN_ACCEPT: 'FARE_BARGAIN_ACCEPT',
  FARE_BARGAIN_REJECT: 'FARE_BARGAIN_REJECT',
  TRAFFIC_JAM: 'TRAFFIC_JAM',
  IMPATIENT_DELAY: 'IMPATIENT_DELAY',
  STOP_HERE: 'STOP_HERE',
  POSITIVE_DRIVING: 'POSITIVE_DRIVING',
  DESTINATION_ARRIVED: 'DESTINATION_ARRIVED',
  LANDMARK_CHATTER: 'LANDMARK_CHATTER',
  BYSTANDER_REACTION: 'BYSTANDER_REACTION',
  POLICE_CHALLAN: 'POLICE_CHALLAN'
});

/**
 * Complete indexed catalogue of Hindi/Hinglish dialogues.
 * Every line has a stable `id` so offline Piper TTS WAV/MP3 voice packs in
 * `/public/assets/audio/hindi_piper/{voiceStyle}/{id}.mp3` map 1:1 automatically.
 */
export const HINDI_DIALOGUE_LINES = Object.freeze([
  // =========================================================================
  // MANDATORY DIALOGUES (1–20) — EXACT DEVANAGARI SPELLING PRESERVED
  // =========================================================================
  {
    id: 'mand_01_ghin_aapse',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.DANGEROUS_DRIVING,
    speaker: 'PASSENGER',
    textHi: 'घिन हमें भी आती है आपसे।',
    textHinglish: 'Ghin humein bhi aati hai aapse.',
    emotion: 'sarcastic',
    priority: 3
  },
  {
    id: 'mand_02_ghin_short',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.DANGEROUS_DRIVING,
    speaker: 'PASSENGER',
    textHi: 'घिन हमें भी आती है।',
    textHinglish: 'Ghin humein bhi aati hai.',
    emotion: 'sarcastic',
    priority: 3
  },
  {
    id: 'mand_03_aaram_se',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.DANGEROUS_DRIVING,
    speaker: 'PASSENGER',
    textHi: 'भैया, थोड़ा आराम से चलाओ!',
    textHinglish: 'Bhaiya, thoda aaram se chalao!',
    emotion: 'frustrated',
    priority: 2
  },
  {
    id: 'mand_04_galat_rasta',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.WRONG_ROUTE,
    speaker: 'PASSENGER',
    textHi: 'भाई, गलत रास्ते पर जा रहे हो!',
    textHinglish: 'Bhai, galat raste par ja rahe ho!',
    emotion: 'frustrated',
    priority: 3
  },
  {
    id: 'mand_05_seedha_chalo',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.WRONG_ROUTE,
    speaker: 'PASSENGER',
    textHi: 'सीधा चलो भैया, इधर नहीं जाना है!',
    textHinglish: 'Seedha chalo bhaiya, idhar nahi jaana hai!',
    emotion: 'frustrated',
    priority: 3
  },
  {
    id: 'mand_06_gaadi_chalani',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.DANGEROUS_DRIVING,
    speaker: 'PASSENGER',
    textHi: 'आपको गाड़ी चलानी भी आती है?',
    textHinglish: 'Aapko gaadi chalani bhi aati hai?',
    emotion: 'sarcastic',
    priority: 3
  },
  {
    id: 'mand_07_saamne_dekh',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.DANGEROUS_DRIVING,
    speaker: 'PASSENGER',
    textHi: 'अरे भाई, सामने देख के चलाओ!',
    textHinglish: 'Are bhai, saamne dekh ke chalao!',
    emotion: 'angry',
    priority: 3
  },
  {
    id: 'mand_08_jaldi_chalo',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.IMPATIENT_DELAY,
    speaker: 'PASSENGER',
    textHi: 'भैया, जल्दी चलो, देर हो रही है!',
    textHinglish: 'Bhaiya, jaldi chalo, der ho rahi hai!',
    emotion: 'frustrated',
    priority: 2
  },
  {
    id: 'mand_09_kitna_paisa',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.FARE_INQUIRY,
    speaker: 'PASSENGER',
    textHi: 'कितना पैसा लोगे?',
    textHinglish: 'Kitna paisa loge?',
    emotion: 'normal',
    priority: 2
  },
  {
    id: 'mand_10_meter_se',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.FARE_INQUIRY,
    speaker: 'PASSENGER',
    textHi: 'मीटर से चलोगे या नहीं?',
    textHinglish: 'Meter se chaloge ya nahi?',
    emotion: 'normal',
    priority: 2
  },
  {
    id: 'mand_11_itna_kaun',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.FARE_BARGAIN_HIGH,
    speaker: 'PASSENGER',
    textHi: 'इतना कौन लेता है भाई?',
    textHinglish: 'Itna kaun leta hai bhai?',
    emotion: 'frustrated',
    priority: 2
  },
  {
    id: 'mand_12_yahin_rok_do',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.STOP_HERE,
    speaker: 'PASSENGER',
    textHi: 'भैया, यहीं रोक दो!',
    textHinglish: 'Bhaiya, yahin rok do!',
    emotion: 'normal',
    priority: 3
  },
  {
    id: 'mand_13_doosra_rasta',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.WRONG_ROUTE,
    speaker: 'PASSENGER',
    textHi: 'हमने आपको दूसरा रास्ता बताया था!',
    textHinglish: 'Humne aapko doosra rasta bataya tha!',
    emotion: 'angry',
    priority: 3
  },
  {
    id: 'mand_14_sambhalkar',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.DANGEROUS_DRIVING,
    speaker: 'PASSENGER',
    textHi: 'जरा गाड़ी संभालकर चलाइए!',
    textHinglish: 'Jara gaadi sambhalkar chalaiye!',
    emotion: 'frustrated',
    priority: 2
  },
  {
    id: 'mand_15_accident_karwa',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.DANGEROUS_DRIVING,
    speaker: 'PASSENGER',
    textHi: 'क्या कर रहे हो भाई? एक्सीडेंट करवा दोगे!',
    textHinglish: 'Kya kar rahe ho bhai? Accident karwa doge!',
    emotion: 'panicked',
    priority: 4
  },
  {
    id: 'mand_16_rasta_galat_pakad',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.WRONG_ROUTE,
    speaker: 'PASSENGER',
    textHi: 'भाई साहब, रास्ता गलत पकड़ लिया आपने!',
    textHinglish: 'Bhai sahab, rasta galat pakad liya aapne!',
    emotion: 'frustrated',
    priority: 3
  },
  {
    id: 'mand_17_brake_lagao',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.HARSH_BRAKE,
    speaker: 'PASSENGER',
    textHi: 'अरे! ब्रेक लगाओ!',
    textHinglish: 'Are! Brake lagao!',
    emotion: 'panicked',
    priority: 4
  },
  {
    id: 'mand_18_itni_tez',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.EXCESSIVE_SPEED,
    speaker: 'PASSENGER',
    textHi: 'इतनी तेज गाड़ी क्यों चला रहे हो?',
    textHinglish: 'Itni tez gaadi kyun chala rahe ho?',
    emotion: 'angry',
    priority: 3
  },
  {
    id: 'mand_19_paise_poore_galat',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.WRONG_ROUTE,
    speaker: 'PASSENGER',
    textHi: 'पैसे पूरे ले रहे हो और रास्ता भी गलत ले जा रहे हो!',
    textHinglish: 'Paise poore le rahe ho aur rasta bhi galat le ja rahe ho!',
    emotion: 'angry',
    priority: 3
  },
  {
    id: 'mand_20_aage_traffic',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.TRAFFIC_JAM,
    speaker: 'PASSENGER',
    textHi: 'भैया, आगे ट्रैफिक है, दूसरा रास्ता ले लो!',
    textHinglish: 'Bhaiya, aage traffic hai, doosra rasta le lo!',
    emotion: 'frustrated',
    priority: 2
  },

  // =========================================================================
  // CONTEXTUAL SUPPLIED CONVERSATIONS (BARGAINING, WRONG DIR, DANGER, ACCIDENT)
  // =========================================================================
  {
    id: 'ctx_bargain_p1',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.FARE_INQUIRY,
    speaker: 'PASSENGER',
    textHi: 'कितने पैसे लगेंगे?',
    textHinglish: 'Kitne paise lagenge?',
    emotion: 'normal',
    priority: 2
  },
  {
    id: 'ctx_bargain_d1',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.FARE_INQUIRY,
    speaker: 'DRIVER',
    textHi: 'दो सौ रुपये लगेंगे।',
    textHinglish: 'Do sau rupaye lagenge.',
    emotion: 'normal',
    priority: 2
  },
  {
    id: 'ctx_bargain_p2',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.FARE_BARGAIN_HIGH,
    speaker: 'PASSENGER',
    textHi: 'अरे भैया, इतना ज्यादा क्यों?',
    textHinglish: 'Are bhaiya, itna zyada kyun?',
    emotion: 'frustrated',
    priority: 2
  },
  {
    id: 'ctx_bargain_d2',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.FARE_BARGAIN_HIGH,
    speaker: 'DRIVER',
    textHi: 'मैडम, ट्रैफिक बहुत है।',
    textHinglish: 'Madam, traffic bahut hai.',
    emotion: 'calm',
    priority: 2
  },
  {
    id: 'ctx_bargain_p3',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.FARE_BARGAIN_HIGH,
    speaker: 'PASSENGER',
    textHi: 'डेढ़ सौ में चलो, नहीं तो रहने दो।',
    textHinglish: 'Dedh sau mein chalo, nahi to rehne do.',
    emotion: 'sarcastic',
    priority: 2
  },

  {
    id: 'ctx_wrong_01',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.WRONG_ROUTE,
    speaker: 'PASSENGER',
    textHi: 'भैया, ये कौन सा रास्ता ले लिया?',
    textHinglish: 'Bhaiya, ye kaun sa rasta le liya?',
    emotion: 'frustrated',
    priority: 3
  },
  {
    id: 'ctx_wrong_02',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.WRONG_ROUTE,
    speaker: 'PASSENGER',
    textHi: 'हमने आपको उधर जाने को बोला था!',
    textHinglish: 'Humne aapko udhar jaane ko bola tha!',
    emotion: 'angry',
    priority: 3
  },
  {
    id: 'ctx_wrong_03',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.WRONG_ROUTE,
    speaker: 'PASSENGER',
    textHi: 'अरे भाई, घुमाओ गाड़ी वापस!',
    textHinglish: 'Are bhai, ghumao gaadi waapas!',
    emotion: 'angry',
    priority: 3
  },

  {
    id: 'ctx_danger_01',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.DANGEROUS_DRIVING,
    speaker: 'PASSENGER',
    textHi: 'घिन हमें भी आती है आपसे!',
    textHinglish: 'Ghin humein bhi aati hai aapse!',
    emotion: 'angry',
    priority: 4
  },
  {
    id: 'ctx_danger_02',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.DANGEROUS_DRIVING,
    speaker: 'PASSENGER',
    textHi: 'जरा ढंग से गाड़ी चलाना सीख लो!',
    textHinglish: 'Jara dhang se gaadi chalana seekh lo!',
    emotion: 'sarcastic',
    priority: 3
  },
  {
    id: 'ctx_danger_03',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.EXCESSIVE_SPEED,
    speaker: 'PASSENGER',
    textHi: 'भैया, हमें सही-सलामत पहुंचा दो बस!',
    textHinglish: 'Bhaiya, humein sahi-salamat pahuncha do bas!',
    emotion: 'panicked',
    priority: 3
  },

  {
    id: 'ctx_accident_01',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.ACCIDENT,
    speaker: 'PASSENGER',
    textHi: 'अरे! ये क्या कर दिया?',
    textHinglish: 'Are! Ye kya kar diya?',
    emotion: 'panicked',
    priority: 5
  },
  {
    id: 'ctx_accident_02',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.ACCIDENT,
    speaker: 'PASSENGER',
    textHi: 'भाई, सामने वाली गाड़ी में ठोक दिया!',
    textHinglish: 'Bhai, saamne wali gaadi mein thok diya!',
    emotion: 'angry',
    priority: 5
  },
  {
    id: 'ctx_accident_03',
    mandatory: true,
    category: DIALOGUE_CATEGORIES.ACCIDENT,
    speaker: 'PASSENGER',
    textHi: 'अब नुकसान कौन भरेगा?',
    textHinglish: 'Ab nuksaan kaun bharega?',
    emotion: 'angry',
    priority: 5
  },

  // =========================================================================
  // EXPANDED AUTHENTIC DELHI HINGLISH & HINDI CONVERSATION POOL
  // =========================================================================
  {
    id: 'exp_bargain_accept_01',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.FARE_BARGAIN_ACCEPT,
    speaker: 'PASSENGER',
    textHi: 'ठीक है भैया, चलो जल्दी बैठते हैं।',
    textHinglish: 'Theek hai bhaiya, chalo jaldi baithte hain.',
    emotion: 'calm',
    priority: 2
  },
  {
    id: 'exp_bargain_accept_02',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.FARE_BARGAIN_ACCEPT,
    speaker: 'PASSENGER',
    textHi: 'चलो डन, पर ट्रैफिक में मत फंसाना।',
    textHinglish: 'Chalo done, par traffic mein mat phansana.',
    emotion: 'normal',
    priority: 2
  },
  {
    id: 'exp_bargain_reject_01',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.FARE_BARGAIN_REJECT,
    speaker: 'PASSENGER',
    textHi: 'इतना महंगा? रहने दो भाई, मैं मेट्रो से चला जाऊंगा।',
    textHinglish: 'Itna mehenga? Rehne do bhai, main Metro se chala jaunga.',
    emotion: 'sarcastic',
    priority: 2
  },
  {
    id: 'exp_bargain_reject_02',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.FARE_BARGAIN_REJECT,
    speaker: 'PASSENGER',
    textHi: 'लूट मचा रखी है दिल्ली में, दूसरा ऑटो देखती हूँ!',
    textHinglish: 'Loot macha rakhi hai Delhi mein, doosra auto dekhti hoon!',
    emotion: 'angry',
    priority: 2
  },

  {
    id: 'exp_speed_01',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.EXCESSIVE_SPEED,
    speaker: 'PASSENGER',
    textHi: 'भाई ये ऑटो है, हवाई जहाज नहीं! धीरे करो!',
    textHinglish: 'Bhai ye auto hai, hawai jahaz nahi! Dheere karo!',
    emotion: 'sarcastic',
    priority: 3
  },
  {
    id: 'exp_brake_01',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.HARSH_BRAKE,
    speaker: 'PASSENGER',
    textHi: 'अरे आराम से ब्रेक मारो, सिर लग जाता अभी!',
    textHinglish: 'Are aaram se brake maaro, sir lag jaata abhi!',
    emotion: 'frustrated',
    priority: 3
  },
  {
    id: 'exp_traffic_01',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.TRAFFIC_JAM,
    speaker: 'PASSENGER',
    textHi: 'दिल्ली का ये जाम कब खत्म होगा यार...',
    textHinglish: 'Delhi ka ye jam kab khatam hoga yaar...',
    emotion: 'frustrated',
    priority: 1
  },
  {
    id: 'exp_delay_01',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.IMPATIENT_DELAY,
    speaker: 'PASSENGER',
    textHi: 'ऑफिस के लिए लेट हो रहा है भैया, थोड़ा तेज चलो ना!',
    textHinglish: 'Office ke liye late ho raha hai bhaiya, thoda tez chalo na!',
    emotion: 'frustrated',
    priority: 2
  },
  {
    id: 'exp_delay_02',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.IMPATIENT_DELAY,
    speaker: 'PASSENGER',
    textHi: 'मेरी ट्रेन छूट जाएगी नई दिल्ली स्टेशन से, जल्दी करो!',
    textHinglish: 'Meri train chhoot jayegi New Delhi Station se, jaldi karo!',
    emotion: 'panicked',
    priority: 2
  },

  // Smooth & Courteous Driving Feedback
  {
    id: 'exp_positive_01',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.POSITIVE_DRIVING,
    speaker: 'PASSENGER',
    textHi: 'वाह भैया, बहुत बढ़िया और आराम से चला रहे हो।',
    textHinglish: 'Waah bhaiya, bahut badhiya aur aaram se chala rahe ho.',
    emotion: 'calm',
    priority: 1
  },
  {
    id: 'exp_positive_02',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.POSITIVE_DRIVING,
    speaker: 'PASSENGER',
    textHi: 'ऐसे ड्राइवर दिल्ली में कम ही मिलते हैं, शाबाश भाई।',
    textHinglish: 'Aise driver Delhi mein kam hi milte hain, shabaash bhai.',
    emotion: 'calm',
    priority: 1
  },

  // Destination Arrival & Payment Conversations
  {
    id: 'exp_arrive_01',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.DESTINATION_ARRIVED,
    speaker: 'PASSENGER',
    textHi: 'पहुंच गए! ये लीजिए आपके पैसे, धन्यवाद भैया।',
    textHinglish: 'Pahunch gaye! Ye lijiye aapke paise, dhanyavaad bhaiya.',
    emotion: 'calm',
    priority: 3
  },
  {
    id: 'exp_arrive_02',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.DESTINATION_ARRIVED,
    speaker: 'PASSENGER',
    textHi: 'UPI चलता है ना? ठीक है, कैश ही रख लीजिए।',
    textHinglish: 'UPI chalta hai na? Theek hai, cash hi rakh lijiye.',
    emotion: 'normal',
    priority: 3
  },
  {
    id: 'exp_arrive_angry_01',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.DESTINATION_ARRIVED,
    speaker: 'PASSENGER',
    textHi: 'जान बचाकर पहुंच गए यही बड़ी बात है! लो अपने पैसे।',
    textHinglish: 'Jaan bachakar pahunch gaye yahi badi baat hai! Lo apne paise.',
    emotion: 'sarcastic',
    priority: 3
  },
  {
    id: 'exp_arrive_driver_01',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.DESTINATION_ARRIVED,
    speaker: 'DRIVER',
    textHi: 'जी धन्यवाद, सामान देख कर उतरिएगा।',
    textHinglish: 'Ji dhanyavaad, saamaan dekh kar utariyega.',
    emotion: 'calm',
    priority: 2
  },

  // Delhi Landmark Cultural Chatter
  {
    id: 'exp_lm_indiagate',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.LANDMARK_CHATTER,
    speaker: 'PASSENGER',
    textHi: 'शाम को इंडिया गेट की रौनक ही अलग होती है।',
    textHinglish: 'Shaam ko India Gate ki raunak hi alag hoti hai.',
    emotion: 'calm',
    priority: 1
  },
  {
    id: 'exp_lm_chandni',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.LANDMARK_CHATTER,
    speaker: 'PASSENGER',
    textHi: 'चांदनी चौक की गलियों में ऑटो निकालना भी एक कला है भैया!',
    textHinglish: 'Chandni Chowk ki galiyon mein auto nikaalna bhi ek kala hai bhaiya!',
    emotion: 'normal',
    priority: 1
  },
  {
    id: 'exp_lm_cp',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.LANDMARK_CHATTER,
    speaker: 'PASSENGER',
    textHi: 'कनॉट प्लेस का इनर सर्कल आज भी वैसा ही शानदार है।',
    textHinglish: 'Connaught Place ka Inner Circle aaj bhi waisa hi shandaar hai.',
    emotion: 'calm',
    priority: 1
  },

  // Street Bystanders & Delhi Traffic Police
  {
    id: 'exp_bystander_01',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.BYSTANDER_REACTION,
    speaker: 'BYSTANDER',
    textHi: 'ओए ऑटो वाले! देख के चला, फुटपाथ पे चढ़ाएगा क्या?',
    textHinglish: 'Oye auto wale! Dekh ke chala, footpath pe chadhayega kya?',
    emotion: 'angry',
    priority: 2
  },
  {
    id: 'exp_police_01',
    mandatory: false,
    category: DIALOGUE_CATEGORIES.POLICE_CHALLAN,
    speaker: 'POLICE',
    textHi: 'ऐ ऑटो! साइड में लगा! ओवरस्पीडिंग का चालान कटेगा।',
    textHinglish: 'Ae auto! Side mein laga! Overspeeding ka challan katega.',
    emotion: 'angry',
    priority: 4
  }
]);

/**
 * Structured multi-turn Delhi fare bargaining script preserving exact user script.
 */
export const FARE_BARGAIN_SCRIPT = Object.freeze([
  { speaker: 'PASSENGER', lineId: 'ctx_bargain_p1' }, // "कितने पैसे लगेंगे?"
  { speaker: 'DRIVER', lineId: 'ctx_bargain_d1' },    // "दो सौ रुपये लगेंगे।"
  { speaker: 'PASSENGER', lineId: 'ctx_bargain_p2' }, // "अरे भैया, इतना ज्यादा क्यों?"
  { speaker: 'DRIVER', lineId: 'ctx_bargain_d2' },    // "मैडम, ट्रैफिक बहुत है।"
  { speaker: 'PASSENGER', lineId: 'ctx_bargain_p3' }  // "डेढ़ सौ में चलो, नहीं तो रहने दो।"
]);

export function getDialogueById(id) {
  return HINDI_DIALOGUE_LINES.find((l) => l.id === id) || null;
}

export function getDialoguesByCategory(category, speaker = null) {
  return HINDI_DIALOGUE_LINES.filter(
    (l) => l.category === category && (!speaker || l.speaker === speaker)
  );
}
