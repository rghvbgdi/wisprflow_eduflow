// Languages. "ready" = evaluated end to end in this prototype; "beta" = AI translation that works but is not yet evaluated.
export const SPEAKERS = [
  { code: 'hinglish', label: 'Hindi + English', sub: 'Mixed, like most Indian classes', rec: 'hi-IN', whisper: 'hi' },
  { code: 'en', label: 'English', sub: 'Indian English', rec: 'en-IN', whisper: 'en' },
  { code: 'hi', label: 'हिन्दी', sub: 'Hindi', rec: 'hi-IN', whisper: 'hi' },
];

export const TARGETS = [
  { code: 'hi', label: 'हिन्दी', name: 'Hindi', status: 'ready', rec: 'hi-IN' },
  { code: 'en', label: 'English', name: 'English', status: 'ready', rec: 'en-IN' },
  { code: 'mr', label: 'मराठी', name: 'Marathi', status: 'beta', rec: 'mr-IN' },
  { code: 'bn', label: 'বাংলা', name: 'Bengali', status: 'beta', rec: 'bn-IN' },
  { code: 'ta', label: 'தமிழ்', name: 'Tamil', status: 'beta', rec: 'ta-IN' },
  { code: 'te', label: 'తెలుగు', name: 'Telugu', status: 'beta', rec: 'te-IN' },
  { code: 'gu', label: 'ગુજરાતી', name: 'Gujarati', status: 'beta', rec: 'gu-IN' },
  { code: 'kn', label: 'ಕನ್ನಡ', name: 'Kannada', status: 'beta', rec: 'kn-IN' },
  { code: 'ml', label: 'മലയാളം', name: 'Malayalam', status: 'beta', rec: 'ml-IN' },
  { code: 'pa', label: 'ਪੰਜਾਬੀ', name: 'Punjabi', status: 'beta', rec: 'pa-IN' },
];

export const speakerOf = (c) => SPEAKERS.find((s) => s.code === c) || SPEAKERS[0];
export const targetOf = (c) => TARGETS.find((t) => t.code === c) || TARGETS[1];
