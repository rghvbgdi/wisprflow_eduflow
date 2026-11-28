// UI strings in English and Hindi. Lesson content is separate (see server seed).
export const LANGS = [
  { code: 'en', name: 'English', native: 'English', ok: true, rec: 'en-IN' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', ok: true, rec: 'hi-IN' },
  { code: 'mr', name: 'Marathi', native: 'मराठी', ok: false },
  { code: 'bn', name: 'Bengali', native: 'বাংলা', ok: false },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்', ok: false },
  { code: 'te', name: 'Telugu', native: 'తెలుగు', ok: false },
  { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી', ok: false },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', ok: false },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം', ok: false },
  { code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', ok: false },
];

const D = {
  en: {
    tagline: 'One teacher. Every learner in their own language.',
    join: 'Join lesson', review: 'Review', start: 'Start listening', pause: 'Pause', resume: 'Resume listening', stop: 'Stop',
    notListening: 'Not listening', listening: 'Listening', paused: 'Paused', ended: 'Lesson ended', waiting: 'Connected · waiting for the teacher',
    teacherPaused: 'Teacher paused', ask: 'Tap to ask', asking: 'Listening to your question…', typeInstead: 'Type instead', mute: 'Mute replies', unmute: 'Unmute replies',
    teacherSaid: 'Teacher said', explanation: 'In your language', replay: 'Replay', lost: "I'm lost", simpler: 'Simpler', unclear: 'Audio unclear',
    unclearHelp: 'Not translated, to avoid guessing. Check the slide or replay the audio.', processing: 'Finding the answer in the lesson…',
    answer: 'Answer', checkSource: 'Check source', followUp: 'Quick question back', resumeAfter: 'Resume listening', restart: 'Restart',
    recap: 'Recap', keyTerms: 'Key terms', transcript: 'Transcript', searchHere: 'Search this lesson', searchCourse: 'Whole course', searching: 'Searching…', noResults: 'Nothing found. Try another word or ask by voice.',
    sayLanguage: 'Say your language', chooseLang: 'Your explanation language', whereLearn: 'Where is the class?', classroom: 'In a classroom', online: 'Online class',
    howHear: 'How will we hear the lesson?', notFunctional: 'Not functional in this prototype', termsSoFar: 'Terms so far', classMix: 'In this class now',
    simulated: 'Simulated lesson audio · no microphone in use', micOn: 'Microphone on', back: 'Back', lessonSaved: 'Saved to your course',
    voiceHint: 'Try: "What did I miss in the last two minutes?"', verify: 'Check these against the original:', jump: 'Jump to latest', lostHere: 'learners lost here',
    askLesson: 'Ask about this lesson', micBlocked: 'Microphone unavailable. You can still type your question.', speechUnsupported: 'Voice input is not supported in this browser. Type your question instead.',
    connLost: 'Connection lost. Reconnecting…', keyNotSet: 'AI key not set', demoMode: 'Demo mode',
  },
  hi: {
    tagline: 'एक शिक्षक। हर विद्यार्थी अपनी भाषा में।',
    join: 'Lesson से जुड़ें', review: 'दोहराएँ', start: 'सुनना शुरू करें', pause: 'रोकें', resume: 'फिर शुरू करें', stop: 'बंद करें',
    notListening: 'सुन नहीं रहा', listening: 'सुन रहा है', paused: 'रुका हुआ', ended: 'Lesson समाप्त', waiting: 'जुड़ गया · शिक्षक की प्रतीक्षा',
    teacherPaused: 'शिक्षक ने रोका', ask: 'पूछने के लिए टैप करें', asking: 'आपका सवाल सुन रहा है…', typeInstead: 'लिखकर पूछें', mute: 'आवाज़ बंद', unmute: 'आवाज़ चालू',
    teacherSaid: 'शिक्षक ने कहा', explanation: 'आपकी भाषा में', replay: 'दोबारा सुनें', lost: 'समझ नहीं आया', simpler: 'आसान रूप', unclear: 'आवाज़ साफ़ नहीं',
    unclearHelp: 'अंदाज़े से बचने के लिए अनुवाद नहीं किया। Slide देखें या audio दोबारा सुनें।', processing: 'Lesson में जवाब खोज रहे हैं…',
    answer: 'जवाब', checkSource: 'स्रोत जाँचें', followUp: 'एक छोटा सवाल', resumeAfter: 'सुनना जारी रखें', restart: 'फिर से शुरू',
    recap: 'सारांश', keyTerms: 'मुख्य शब्द', transcript: 'ट्रांसक्रिप्ट', searchHere: 'इस lesson में खोजें', searchCourse: 'पूरा course', searching: 'खोज रहे हैं…', noResults: 'कुछ नहीं मिला। दूसरा शब्द आज़माएँ या बोलकर पूछें।',
    sayLanguage: 'अपनी भाषा बोलें', chooseLang: 'आपकी भाषा', whereLearn: 'क्लास कहाँ है?', classroom: 'कक्षा में', online: 'ऑनलाइन क्लास',
    howHear: 'Lesson कैसे सुनें?', notFunctional: 'इस prototype में अभी काम नहीं करता', termsSoFar: 'अब तक के शब्द', classMix: 'अभी क्लास में',
    simulated: 'नकली (simulated) lesson audio · माइक्रोफ़ोन इस्तेमाल नहीं हो रहा', micOn: 'माइक्रोफ़ोन चालू', back: 'वापस', lessonSaved: 'आपके course में सहेजा गया',
    voiceHint: 'बोलें: "पिछले दो मिनट में क्या छूट गया?"', verify: 'इन्हें मूल से मिलाएँ:', jump: 'सबसे नए पर जाएँ', lostHere: 'विद्यार्थी यहाँ उलझे',
    askLesson: 'इस lesson के बारे में पूछें', micBlocked: 'माइक्रोफ़ोन उपलब्ध नहीं। आप लिखकर पूछ सकते हैं।', speechUnsupported: 'इस browser में आवाज़ से इनपुट नहीं चलता। लिखकर पूछें।',
    connLost: 'कनेक्शन टूट गया। फिर जुड़ रहे हैं…', keyNotSet: 'AI key सेट नहीं', demoMode: 'डेमो मोड',
  },
};
export const tr = (lang) => (k) => (D[lang] || D.en)[k] ?? D.en[k] ?? k;
export const recLang = (lang) => LANGS.find((l) => l.code === lang)?.rec || 'en-IN';
