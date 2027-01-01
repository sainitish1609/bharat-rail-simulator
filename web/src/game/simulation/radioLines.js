// What is said on the walkie-talkie: who, the words on the screen, the spoken Hindi (recorded by scripts/radio/record.sh into
// public/assets/audio/radio/<id>.mp3) and the voice. The wording is the game's own, in the manner of Indian railway crews; it is not
// an official script. {name} = a station's name, {n} = a coach (on the screen only). Pure data.
export const SPEAKERS = { guard: 'Guard', control: 'Section control', master: 'Station master', gang: 'Track gang', driver: 'Driver of the other train', gate: 'Gatekeeper' };
const V = { guard: 'hm_omega', control: 'hf_alpha', master: 'hm_psi', gang: 'hm_psi', driver: 'hm_omega', gate: 'hf_beta' };
const L = (from, en, hi) => ({ from, en, hi, voice: V[from] });
export const RADIO_LINES = {
  allright: L('guard', 'Guard here. The whole train has started and the brake pipe pressure is good. All right!', 'लोको पायलट जी, गार्ड बोल रहा हूँ। पूरी गाड़ी चल चुकी है, ब्रेक पाइप का प्रेशर ठीक है। ऑल राइट।'),
  elephants: L('control', 'Elephants are close to the line ahead. Forest staff are with them. Slow below 45 and whistle.', 'लोको पायलट, आगे लाइन के पास हाथियों का झुंड है। वन विभाग के लोग वहाँ हैं। पैंतालीस से नीचे चलिए और सीटी बजाइए।'),
  elephantsOk: L('control', 'The herd is safe. The forest staff thank you.', 'झुंड सुरक्षित है। वन विभाग की तरफ़ से आपका धन्यवाद।'),
  tiger: L('control', 'A tiger has been seen near the line ahead. Keep your doors shut and whistle now and then.', 'लोको पायलट, आगे लाइन के पास बाघ देखा गया है। दरवाज़े बंद रखिए, और बीच बीच में सीटी बजाइए।'),
  tigerOk: L('guard', 'I saw it too, sir! What a sight.', 'सर, मैंने भी देखा! क्या नज़ारा था।'),
  cattle: L('gate', 'Animals are crossing the line ahead of you. Please whistle and come slowly.', 'लोको पायलट जी, आगे जानवर लाइन पार कर रहे हैं। कृपया सीटी बजाइए और धीरे आइए।'),
  cattleOk: L('gate', 'They are all across. Thank you.', 'सब पार हो गए। धन्यवाद।'),
  gang: L('gang', 'We are working beside your track ahead. Please whistle and pass at 30.', 'लोको पायलट जी, हम आगे ट्रैक पर काम कर रहे हैं। सीटी बजाइए और तीस की स्पीड से निकलिए।'),
  gangOk: L('gang', 'All men are clear. Thank you, have a good run!', 'सब लोग साइड में हैं। धन्यवाद, शुभ यात्रा।'),
  gangFast: L('gang', 'That was fast, sir! Please take care next time.', 'सर, बहुत तेज़ निकले! अगली बार ध्यान रखिए।'),
  loop: L('master', '{name} here. I can take you on the main line or on a side track. Which do you want?', 'लोको पायलट जी, स्टेशन मास्टर बोल रहा हूँ। आपको मेन लाइन पर लूँ या लूप लाइन पर? आप बताइए।'),
  loopMain: L('master', 'Main line it is. The points are set and locked.', 'ठीक है, मेन लाइन। पॉइंट सेट और लॉक हैं।'),
  loopSide: L('master', 'Side track it is. The points are set. Take them at 30.', 'ठीक है, लूप लाइन। पॉइंट सेट हैं। तीस की स्पीड से आइए।'),
  smoke: L('driver', 'I just passed you. There is smoke at a wheel of your coach {n}. Please have it checked.', 'भाई साहब, अभी आपकी गाड़ी के एक कोच के पहिये से धुआँ दिखा। कृपया चेक करवा लीजिए।'),
  smokeStop: L('guard', 'Understood. Stop where it is safe and I will walk to the coach.', 'समझ गया। सुरक्षित जगह गाड़ी रोकिए, मैं कोच तक जाता हूँ।'),
  smokeFixed: L('guard', 'A brake block was sticking. I have freed it. You can start, all right!', 'ब्रेक ब्लॉक चिपक गया था, मैंने छुड़ा दिया है। अब चल सकते हैं। ऑल राइट।'),
  smokeGo: L('guard', 'All right, I will keep an eye on it and look at the next stop.', 'ठीक है, मैं नज़र रखता हूँ। अगले स्टेशन पर देख लेंगे।'),
  sick: L('guard', 'A passenger in coach {n} is unwell. Shall I ask for a doctor at {name}?', 'सर, एक यात्री की तबीयत ख़राब है। अगले स्टेशन पर डॉक्टर बुलवा लूँ?'),
  sickYes: L('master', 'A doctor and a stretcher will be on the platform.', 'डॉक्टर और स्ट्रेचर प्लेटफ़ॉर्म पर तैयार रहेंगे।'),
  sickNo: L('guard', 'All right. A doctor on the train is looking after them.', 'ठीक है सर। ट्रेन में एक डॉक्टर हैं, वही देख रहे हैं।'),
  sickOk: L('guard', 'The doctor is with the passenger now. Well done.', 'डॉक्टर यात्री के पास पहुँच गए हैं। बहुत अच्छा।'),
  gate: L('gate', 'Level crossing ahead: the gate is shut and locked. The line is clear for you.', 'लोको पायलट जी, आगे फाटक बंद और लॉक है। आपके लिए लाइन क्लियर है।'),
  meet: L('driver', 'Good day! The line behind me is clear and the signals are good. Have a safe run.', 'नमस्ते! पीछे लाइन क्लियर है, सिग्नल अच्छे मिल रहे हैं। आपकी यात्रा शुभ हो।'),
  thanks: L('guard', 'Thank you, sir.', 'धन्यवाद सर।'),
};
