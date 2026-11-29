// Script for the automated demo. Plain data (no JSX) so the voice generator script can import it too.

export const NARRATION = {
  n1: 'This is a Class 10 physics class in an ordinary Indian classroom. The teacher mixes Hindi and English. Riya follows in Hindi; her classmate follows in English.',
  n2: 'As the teacher speaks, every word appears live. A moment later, each sentence appears in Hindi and in English.',
  n3: 'The teacher just said: force equals mass into acceleration. EduFlow recognises the formula and pins it to the formula board, with what each symbol means and its unit.',
  n4: 'Now the teacher puts numbers into it. The worked example is linked under the same formula, with the exact time it was said.',
  n5: 'Students at the back get noisy. EduFlow marks this line as unclear and does not guess. The hearing meter warns Riya.',
  n6: 'Riya missed that part. She holds the class and asks by voice: what did I miss in the last two minutes?',
  n7: 'The answer comes only from what the teacher said, with times she can tap to jump back.',
  n8: 'Next, a formula doubt. What does a mean in F equals m times a? Answered from the class.',
  n9: 'And a question the teacher never covered. EduFlow works it out step by step, and labels it clearly as not from the class.',
  n10: 'Riya resumes the class. The teacher rearranges the formula, and the formula board updates by itself.',
  n11: 'Lost on a step? One tap explains it again in simpler Hindi. And she stars the exam-important line.',
  n12: 'When the class ends, Riya gets a revision kit: a recap in Hindi, a formula sheet with every worked example, and practice questions made only from this class.',
  n13: 'All of it can be downloaded as notes. That is EduFlow. Now try it in your own class.',
};

export const CHAPTERS = ['Live class', 'Formula board', 'Noisy room', 'Ask a doubt', 'Stay on track', 'Revision kit'];

// Doubts Riya asks (answers are pre-written for the demo; in a real class they are generated from the class transcript).
export const DEMO_DOUBTS = {
  missed: {
    q: 'पिछले 2 मिनट में क्या छूट गया?',
    answer: {
      found: true, via: 'llm',
      text: '[01:43] acceleration यानी velocity बदलने की दर; constant velocity में net force शून्य।\n[02:10] Units: mass kg में, acceleration m/s² में, force N में। 1 N = 1 kg·m/s²।\n[03:06] Example 1: F = m × a = 5 × 2 = 10 N। जवाब के साथ unit लिखें।\n[03:34] यहाँ आवाज़ साफ़ नहीं थी, इसलिए अंदाज़ा नहीं लगाया।',
      speak: 'पिछले दो मिनट में units और पहला example समझाया गया। 03:06 पर देखें।',
      cite: ['s5', 's6', 's8', 's9'],
    },
  },
  formula: {
    q: 'F = m × a में a का मतलब क्या है?',
    answer: {
      found: true, via: 'llm',
      text: 'a = acceleration (त्वरण), यानी velocity बदलने की दर। इसकी unit m/s² है।\nटीचर ने इसे [01:15] पर formula में और [01:43] पर समझाया।',
      speak: 'a का मतलब acceleration है, unit m/s²।',
      cite: ['s4', 's5'],
    },
  },
  calc: {
    q: 'अगर mass 8 kg और acceleration 3 m/s² हो, तो force कितना?',
    answer: {
      found: false, general: true, via: 'tutor',
      text: 'यह class में नहीं पूछा गया, इसलिए class के formula से हल किया:\nF = m × a\nF = 8 kg × 3 m/s²\nF = 24 N',
      speak: 'Force 24 newton होगा।',
      cite: ['s4'],
    },
  },
};
