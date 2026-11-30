// "Crew flow": talk to the agents. "Book Agent, run on message 3." "Class agent and visual agent on the last one."
// "Language agent, do this." (no message named -> the app asks which). Pure functions, English + Hindi/Hinglish.

const AGENTS = [
  ['book', /(?:book|बुक|किताब|पुस्तक)\s*(?:agents?|a gent|एजेंट|एजेन्ट|एजन्ट|एजेंत|ऐजेंट|एजेण्ट|इजेंट|एजेंट्स)/gi],
  ['class', /(?:class|क्लास|कक्षा)\s*(?:agents?|a gent|एजेंट|एजेन्ट|एजन्ट|एजेंत|ऐजेंट|एजेण्ट|इजेंट|एजेंट्स)/gi],
  ['language', /(?:language|लैंग्वेज|लैंग्वेज|भाषा)\s*(?:agents?|a gent|एजेंट|एजेन्ट|एजन्ट|एजेंत|ऐजेंट|एजेण्ट|इजेंट|एजेंट्स)/gi],
  ['visual', /(?:visuals?|विज़ुअल|विजुअल|विजूअल|वीज़ुअल)\s*(?:agents?|a gent|एजेंट|एजेन्ट|एजन्ट|एजेंत|ऐजेंट|एजेण्ट|इजेंट|एजेंट्स)/gi],
];
const LOOSE = [
  ['book', /\bbooks?\b|बुक|किताब|पुस्तक/gi],
  ['class', /\bclass\b|क्लास|कक्षा/gi],
  ['language', /\blanguage\b|लैंग्वेज|भाषा/gi],
  ['visual', /\bvisuals?\b|विज़ुअल|विजुअल|विजूअल/gi],
];
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, saat: 7, aath: 8, nau: 9, das: 10,
  'वन': 1, 'टू': 2, 'थ्री': 3, 'फोर': 4, 'फाइव': 5, 'सिक्स': 6, 'सेवन': 7, 'एट': 8, 'नाइन': 9, 'टेन': 10,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10 };
// "one" and "do" are everyday English words ("the last one", "do this"): they only count after "message" / "number"
const AMBIGUOUS = new Set(['one', 'do']);
const DEV = '०१२३४५६७८९';
const digits = (s) => String(s).replace(/[०-९]/g, (d) => DEV.indexOf(d));
const LAST = /\b(?:last|latest|newest|most recent|recent one)\b|पिछला|आखिरी|आख़िरी|अंतिम|latest wala/i;
const PREV = /\b(?:previous|second last|one before|before that)\b|उससे पहले|पिछले से पहले/i;
const THIS = /\b(?:this|that|it|this one|that one)\b|\bइस(?:पर|े)?\b|\bइसे\b|\bये\b|\bयह\b/i;
const CUE = /\b(?:run|do|use|call|find|check|draw|explain|show|select|apply|start|on|for|with|chalao|karo|kar|dhundo)\b|चलाओ|चलाइए|करो|कीजिए|ढूंढो|ढूँढो|खोजो|दिखाओ|बनाओ|समझाओ|पर|के लिए|से/i;
const QUESTION = /^\s*(?:what|why|how|who|when|where|which|is|are|does|do you|can you tell)\b|^\s*(?:क्या|क्यों|कैसे|कौन|कब|कहाँ|कहां)\b/i;

/** -> null (not a crew command) | { agents: [id], refs: [number|'last'|'prev'], ask: boolean } */
export function parseCrewCommand(raw) {
  const text = digits(String(raw || '')).replace(/\s+/g, ' ').trim();
  if (!text || text.length > 240) return null;
  const found = [];
  for (const [id, re] of AGENTS) { re.lastIndex = 0; let m; while ((m = re.exec(text))) found.push({ id, at: m.index, end: m.index + m[0].length }); }
  if (!found.length) {
    const mm = text.match(/(?:message|msg|number|#|मैसेज|संदेश|नंबर)\s*(?:number\s*)?(\d{1,3}|[A-Za-z\u0900-\u097F]+)/i);
    const explicit = !!mm && (/^\d/.test(mm[1]) || mm[1].toLowerCase() in WORDS) && /\b(?:run|on|do|use|call)\b|रन|चलाओ|करो|पर/i.test(text);
    if (explicit) for (const [id, re] of LOOSE) { re.lastIndex = 0; const m = re.exec(text); if (m) found.push({ id, at: m.index, end: m.index + m[0].length }); }
  }
  if (!found.length) return null;
  found.sort((a, b) => a.at - b.at);
  const agents = [...new Set(found.map((f) => f.id))];
  // what is left once the agent names are removed: message references live there
  let rest = text;
  for (const f of [...found].reverse()) rest = rest.slice(0, f.at) + ' ' + rest.slice(f.end);
  const refs = [];
  const add = (pos, v) => refs.push({ pos, v });
  for (const m of rest.matchAll(/(?:message|messages|msg|number|no\.?|#|मैसेज|संदेश|नंबर|नम्बर)\s*(?:number\s*|no\.?\s*)?(\d{1,3})/gi)) add(m.index, Number(m[1]));
  for (const m of rest.matchAll(/(?:message|msg|number|मैसेज|संदेश|नंबर)\s+([A-Za-zऀ-ॿ]+)/gi)) { const w = WORDS[m[1].toLowerCase()]; if (w) add(m.index, w); }
  const relative = PREV.test(rest) || LAST.test(rest);
  if (!refs.length && !relative) {
    for (const m of rest.matchAll(/(?:^|[\s,#])(\d{1,3})(?:st|nd|rd|th)?(?=$|[\s,.!?])/g)) add(m.index, Number(m[1]));
    for (const m of rest.matchAll(/(?:^|[\s,])([A-Za-zऀ-ॿ]+)(?=$|[\s,.!?])/g)) { const k = m[1].toLowerCase(); const w = WORDS[k]; if (w && !AMBIGUOUS.has(k)) add(m.index, w); }
  }
  if (PREV.test(rest)) add(rest.search(PREV), 'prev');
  else if (LAST.test(rest)) add(rest.search(LAST), 'last');
  refs.sort((a, b) => a.pos - b.pos);
  const values = refs.map((r) => r.v);
  const ask = !values.length;
  // "What does the Book Agent do?" is a question about the product, not a command
  if (QUESTION.test(text) && !values.length) return null;
  const words = text.split(/\s+/).length;
  if (!values.length && !CUE.test(rest) && !THIS.test(rest) && words > 6) return null; // a long sentence that merely names an agent
  return { agents, refs: values, ask };
}

const NAME = { book: 'Book Agent', class: 'Class Agent', language: 'Language Agent', visual: 'Visual Agent' };
export const agentName = (id) => NAME[id] || id;

/**
 * Decide what to run. count = number of messages on screen (numbered 1..count in the left column).
 * -> { runs: [{ agent, index }] } | { popup: [agent] } | { error }
 */
export function resolveCrewCommand(cmd, count) {
  if (!cmd) return null;
  if (!count) return { error: 'There are no messages yet. Start the class first.' };
  if (cmd.ask) return { popup: cmd.agents };
  const at = (v) => (v === 'last' ? count : v === 'prev' ? count - 1 : v);
  const idx = cmd.refs.map(at);
  const bad = idx.find((i) => !(i >= 1 && i <= count));
  if (bad !== undefined) return { error: `There is no message ${bad}. Messages go from 1 to ${count}.` };
  if (idx.length === 1) return { runs: cmd.agents.map((agent) => ({ agent, index: idx[0] })) };
  if (idx.length === cmd.agents.length) return { runs: cmd.agents.map((agent, i) => ({ agent, index: idx[i] })) };
  return { error: 'I heard several agents and messages. Say each agent with its message, for example “Book Agent on 2, Visual Agent on 3”.' };
}
