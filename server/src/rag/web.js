// Web search for questions that are NOT in the textbook. Only ever called after the student says yes.
// Tavily is reached through its MCP server (tavily-mcp) with LangChain's MCP adapter; if MCP cannot start
// (no npx, offline package registry...) the same Tavily API is called directly over HTTPS.
import { MultiServerMCPClient } from '@langchain/mcp-adapters';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { JsonOutputParser } from '@langchain/core/output_parsers';
import { jsonModel, llmAvailable } from './llm.js';
import { LANG_NAMES } from '../ai.js';

export const tavilyKey = () => {
  const k = (process.env.TAVILY_API_KEY || '').trim();
  return k && !/^(your_|placeholder|xxx|changeme|tvly-x)/i.test(k) ? k : '';
};
export const webAvailable = () => !!tavilyKey();
export const googleLink = (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;

/* ---------- MCP client (started lazily, reused) ---------- */
let mcp = null;
let tool = null;
async function getSearchTool() {
  if (tool) return tool;
  mcp = new MultiServerMCPClient({
    throwOnLoadError: true,
    mcpServers: {
      tavily: { transport: 'stdio', command: 'npx', args: ['-y', 'tavily-mcp@latest'], env: { ...process.env, TAVILY_API_KEY: tavilyKey() } },
    },
  });
  const tools = await mcp.getTools();
  tool = tools.find((t) => /search/i.test(t.name) && !/extract|crawl|map|research/i.test(t.name));
  if (!tool) throw new Error('Tavily MCP server exposes no search tool (tools: ' + tools.map((t) => t.name).join(', ') + ')');
  return tool;
}

/** Tavily MCP text: "Answer: ..." then per result "Title / [ID] / URL / Content / [Raw Content] / [Favicon]", then optional "Images:". */
export function parseTavilyText(text) {
  const body = String(text || '').split(/\n\s*Images:\s*\n/)[0];
  const blocks = body.split(/(?:^|\n)\s*Title:\s*/).slice(1);
  const out = [];
  for (const b of blocks) {
    const title = b.split('\n')[0].trim();
    const url = (b.match(/^\s*URL:\s*(\S+)/m) || [])[1];
    const content = (b.match(/^\s*Content:\s*([\s\S]*?)(?=\n\s*(?:Raw Content|Favicon|ID):|\s*(?![\s\S]))/m) || [])[1];
    if (url && content) out.push({ title, url: url.trim(), content: content.trim().slice(0, 700) });
  }
  return out;
}
const asText = (r) => (typeof r === 'string' ? r : Array.isArray(r) ? r.map((x) => (typeof x === 'string' ? x : x?.text || '')).join('\n') : JSON.stringify(r));

async function viaMcp(query) {
  const t = await getSearchTool();
  const raw = asText(await t.invoke({ query, max_results: 5, search_depth: 'basic' }));
  const results = parseTavilyText(raw);
  if (!results.length) throw new Error('Tavily MCP returned no parsable results: ' + raw.slice(0, 160));
  return results;
}

async function viaRest(query) {
  const r = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tavilyKey()}` },
    body: JSON.stringify({ query, max_results: 5, search_depth: 'basic' }),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw Object.assign(new Error(`Tavily ${r.status}`), { status: r.status });
  const d = await r.json();
  return (d.results || []).map((x) => ({ title: x.title, url: x.url, content: String(x.content || '').slice(0, 700) }));
}

const rejected = (e) => e?.status === 401 || e?.status === 403 || /unauthori[sz]ed|invalid api key|missing or invalid/i.test(String(e?.message));

/** Start the Tavily MCP server in the background at boot (the first npx start takes ~10 s), only when a key is set. */
export function warmUpWebSearch() {
  if (!webAvailable()) return;
  getSearchTool().then(() => console.log('[web] Tavily MCP ready')).catch((e) => { tool = null; console.warn('[web] Tavily MCP not started (REST fallback will be used):', String(e.message).slice(0, 120)); });
}

export async function searchWeb(query) {
  try { return { via: 'mcp', results: await viaMcp(query) }; }
  catch (e) {
    tool = null;
    if (rejected(e)) throw Object.assign(new Error('Tavily rejected the API key'), { status: 401, code: 'WEB_KEY_INVALID' });
    console.warn('[web] Tavily MCP failed, using the REST API:', String(e.message).slice(0, 140));
    return { via: 'rest', results: await viaRest(query) };
  }
}

/* ---------- answer from the search results, in the student's language ---------- */
const SUMMARISE = ChatPromptTemplate.fromMessages([
  ['system', `You help a Class 9 student. Their question is NOT covered in their textbook, so they allowed a web search. Answer using ONLY the WEB RESULTS below; do not add facts from elsewhere. Write in {language}: simple, accurate, at most 6 short lines. Keep formulas, numbers and units exact; keep scientific terms in English. If the results do not answer the question, say so honestly. Return JSON {{"answer": "<text>", "used": [1, 2]}} where "used" are the result numbers you relied on (best first, at most 3).`],
  ['human', 'QUESTION: {question}\n\nWEB RESULTS:\n{results}'],
]);

export async function answerFromWeb({ question, lang = 'en' }) {
  const { via, results } = await searchWeb(question);
  const sources = results.slice(0, 5).map((r, i) => ({ n: i + 1, title: r.title, url: r.url, snippet: r.content.slice(0, 200) }));
  if (!results.length) return { via, text: null, sources: [], searchLink: googleLink(question) };
  if (!llmAvailable()) return { via, text: null, sources, note: 'AI key not set: here are the web results.', searchLink: googleLink(question) };
  try {
    const out = await SUMMARISE.pipe(jsonModel()).pipe(new JsonOutputParser()).invoke({
      language: LANG_NAMES[lang] || 'English',
      question,
      results: results.slice(0, 5).map((r, i) => `[${i + 1}] ${r.title} (${r.url})\n${r.content}`).join('\n\n'),
    });
    const used = (Array.isArray(out.used) ? out.used : []).map(Number).filter((n) => n >= 1 && n <= sources.length);
    const order = [...new Set(used)];
    return { via, text: String(out.answer || '').trim().slice(0, 1200) || null, sources: [...order.map((n) => sources[n - 1]), ...sources.filter((s) => !order.includes(s.n))], searchLink: googleLink(question) };
  } catch (e) {
    console.warn('[web] summarise failed:', e.message?.slice(0, 100));
    return { via, text: null, sources, note: 'The AI service is busy, so here are the web results.', searchLink: googleLink(question) };
  }
}
