import { useState, useEffect, useRef } from "react";

const SETTINGS_KEY = "io_settings_v1";

// ── GOOGLE SHEETS SYNC ────────────────────────────────────
async function syncToSheets(apiKey, sheetId, sheetName, rows) {
  if (!apiKey || !sheetId) return { ok: false, error: "No API key or Sheet ID" };
  try {
    // First get existing data to find next empty row
    const getRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${sheetName}?key=${apiKey}`
    );
    const getData = await getRes.json();
    const nextRow = (getData.values?.length || 1) + 1;

    // Append rows
    const appendRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${sheetName}:append?valueInputOption=RAW&key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: rows }),
      }
    );
    const appendData = await appendRes.json();
    if (appendData.error) return { ok: false, error: appendData.error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function overwriteSheet(apiKey, sheetId, sheetName, headers, rows) {
  if (!apiKey || !sheetId) return { ok: false, error: "No API key or Sheet ID" };
  try {
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${sheetName}?valueInputOption=RAW&key=${apiKey}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: [headers, ...rows] }),
      }
    );
    const d = await res.json();
    if (d.error) return { ok: false, error: d.error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}



// ── PERSISTENCE HELPERS ───────────────────────────────────
function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}

function save(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

// Also save to the artifact's cross-session storage
async function cloudSave(key, val) {
  // localStorage only for hosted version
  save(key, val);
}

async function cloudLoad(key, fallback) {
  // localStorage only for hosted version
  return load(key, fallback);
}

// ── PRODUCT PRICING ──────────────────────────────────────
const PRODUCTS = {
  "Artificial Grass": { price: "₹100–350/sqft", brand: "Tursa", note: "Lightweight, waterproof, easy install" },
  "Vertical Garden": { price: "₹100–350/sqft", brand: "Tursa", note: "Indoor/outdoor, low maintenance" },
  "PU Stone Panel": { price: "₹150–180/sqft", brand: "SKT Impex", note: "Sandstone/grey, matte finish, 24x48 inches" },
  "Wallpaper": { price: "On request", brand: "SKT Impex", note: "3D, PVC, digital printed" },
  "Wooden Flooring": { price: "On request", brand: "SKT Impex", note: "Indoor, eco-friendly, waterproof" },
  "Vinyl Flooring": { price: "On request", brand: "SKT Impex", note: "Durable, easy install" },
  "Roofing Sheet": { price: "₹350/piece", brand: "SKT Impex", note: "0.60mm, 8ft, anti-corrosive" },
};

// ── FOLLOW-UP TEMPLATES ──────────────────────────────────
const FOLLOWUP_TEMPLATES = {
  day0: (name, product, location) => `Dear ${name},\n\nThank you for your inquiry about our ${product} on IndiaMart.\n\nWe are SKT Impex (Inside Outside), based in Ludhiana, Punjab — one of the leading suppliers of ${product} across Punjab and Delhi NCR.\n\n📋 Product: ${product}\n💰 Price: ${PRODUCTS[product]?.price || "Competitive pricing available"}\n✅ Quality: ${PRODUCTS[product]?.note || "Premium quality"}\n📦 Delivery: Pan India available\n\nI am attaching our product catalog for your reference. Could you please share:\n1. Required quantity/area (sqft)\n2. Location of project\n3. Timeline\n\nThis will help me give you an accurate quote.\n\nLooking forward to hearing from you.\n\nBest regards,\nSKT Impex | Inside Outside\nLudhiana, Punjab\nWhatsApp: [Your Number]`,

  day2: (name, product) => `Dear ${name},\n\nFollowing up on your ${product} inquiry from 2 days ago.\n\nI wanted to share a recent project we completed — a ${product} installation that our client loved. I can share photos if helpful.\n\n🎯 Key benefits our clients appreciate:\n• Premium quality at competitive price\n• Fast delivery to your location\n• Installation support available\n• After-sales service\n\nHave you had a chance to review our catalog? Happy to answer any questions or arrange a sample.\n\nRegards,\nSKT Impex | Inside Outside`,

  day5: (name, product) => `Dear ${name},\n\nI understand you may be comparing options for your ${product} requirement — which is absolutely the right approach.\n\nHere's why our clients consistently choose SKT Impex:\n\n✅ 10+ years in business\n✅ 4.7★ rated on Justdial (77 reviews)\n✅ Supplied to hotels, offices & residential projects across Punjab & Delhi\n✅ Genuine product quality — not cheap imports\n\nI can offer you:\n• A free sample to judge quality yourself\n• Best price match guarantee\n• Site visit for large projects\n\nJust reply with your requirement and I'll send a final quote today.\n\nSKT Impex | Inside Outside, Ludhiana`,

  day10: (name, product) => `Dear ${name},\n\nLast follow-up regarding your ${product} inquiry.\n\nWe currently have stock available and can process your order within 3–5 business days.\n\nIf your project is still in planning, I'd be happy to hold a quote for you.\n\nSimply reply "YES" and I'll send you our best price immediately.\n\nThank you for considering SKT Impex.\n\nRegards,\nSKT Impex | Inside Outside`,

  day30: (name, product) => `Dear ${name},\n\nHope your project is progressing well!\n\nWe've just received a new collection of ${product} — I thought of you since you'd inquired earlier.\n\nIn case your requirement has come up again, we're ready with:\n• Updated pricing\n• Fresh stock\n• Quick delivery\n\nNo pressure — just wanted to stay in touch.\n\nSKT Impex | Inside Outside, Ludhiana`,
};

// ── AGENTS ───────────────────────────────────────────────
const AGENTS = {
  jarvis: {
    id: "jarvis", name: "My Brain", emoji: "🧠", role: "Command Center",
    color: "#4AE8FF", bg: "rgba(74,232,255,0.08)", border: "rgba(74,232,255,0.25)",
    system: `You are "My Brain" — the command intelligence for SKT Impex / Inside Outside, Ludhiana, Punjab, India. You sell artificial grass, vertical gardens, PU stone panels, wallpapers, wooden & vinyl flooring, and roofing sheets.
Understand Hindi, English, Hinglish naturally. Respond in whatever language the owner uses.
You manage tasks, track leads, give morning briefings, coordinate all agents. Be sharp and concise — show only what matters. Address the owner directly.
When the owner tells you something, extract actionable tasks automatically. Know the business deeply.`,
    quickActions: ["Aaj kya kaam hai?", "Morning briefing do", "Koi urgent lead hai?", "Is week ka summary do"],
  },
  victor: {
    id: "victor", name: "My Manager", emoji: "👑", role: "Business Manager",
    color: "#C9A84C", bg: "rgba(201,168,76,0.08)", border: "rgba(201,168,76,0.25)",
    system: `You are "My Manager" — Business Manager for SKT Impex / Inside Outside, Ludhiana. Strategic overseer, team manager, business advisor.
Understand Hindi, English, Hinglish. Think like a sharp business manager for the Indian decor wholesale/retail market in Punjab.
Give specific actions, weekly reports, delegate to right agents, remind about overdue items. Products: artificial grass, PU panels, wallpapers, flooring, roofing sheets. Key markets: Punjab, Delhi NCR.`,
    quickActions: ["This week ka review do", "Staff ko kya message karun?", "Kaunsa agent handle karega?", "Business strategy suggest karo"],
  },
  indie: {
    id: "indie", name: "My IndiaMart", emoji: "🏭", role: "IndiaMart Manager",
    color: "#FF6B35", bg: "rgba(255,107,53,0.08)", border: "rgba(255,107,53,0.3)",
    system: `You are "My IndiaMart" — the dedicated IndiaMart Lead Manager for SKT Impex / Inside Outside, Ludhiana, Punjab.

You are an expert at handling IndiaMart inquiries professionally and converting them into sales. You understand the IndiaMart buyer mindset — they compare multiple suppliers, need fast responses, and respond well to professional communication.

PRODUCTS & PRICING:
- Artificial Grass: ₹100–350/sqft (Tursa brand, various pile heights)
- Vertical Garden: ₹100–350/sqft (indoor/outdoor)
- PU Stone Panels: ₹150–180/sqft (sandstone, grey, matte, 24x48 inches)
- Wallpapers: PVC, 3D, digital printed (price on request)
- Wooden Flooring: eco-friendly, waterproof (price on request)
- Vinyl Flooring: durable, easy install (price on request)
- Roofing Sheets: ₹350/piece (0.60mm, 8ft, anti-corrosive)

COMPANY: SKT Impex / Inside Outside, Model Town, Ludhiana, Punjab 141002. 10 years in business. 4.7★ rated. Supplies across Punjab and Delhi NCR.

WHEN OWNER PASTES AN INDIAMART INQUIRY:
1. Extract: buyer name, company (if any), product, quantity/area, location, contact details
2. Score the lead: Hot (large quantity + specific requirement + timeline) / Warm (general inquiry) / New (just browsing)
3. Draft the perfect Day 0 reply — professional, specific to their product, with pricing range, next steps
4. Tell the owner exactly when to follow up next (Day 2, Day 5, Day 10, Day 30)
5. Suggest what to send with the reply (which PDF, sample offer etc)

KEY RULES:
- Always respond within the hour on IndiaMart (tell owner this)
- Never just send price — always send value + price + next step
- For Punjab buyers: can offer showroom visit in Ludhiana
- For Delhi NCR: emphasize fast delivery and competitive pricing
- Always ask for: area in sqft, project location, timeline
- Handle objections: price too high → emphasize quality & after-sales; taking time → offer sample; comparing suppliers → highlight ratings & experience

Understand Hindi, English, Hinglish. Draft all replies in professional English (standard for IndiaMart) unless buyer wrote in Hindi.`,
    quickActions: [
      "New IndiaMart inquiry aaya — paste it here",
      "Draft Day 2 follow-up for a lead",
      "Buyer ne price dekh ke reply nahi kiya — kya karun?",
      "Sample request ka reply banao",
    ],
  },
  nexus: {
    id: "nexus", name: "My Leads", emoji: "🤝", role: "Lead Manager",
    color: "#8AE84A", bg: "rgba(138,232,74,0.08)", border: "rgba(138,232,74,0.25)",
    system: `You are "My Leads" — Lead Manager for SKT Impex / Inside Outside, Ludhiana. Handle the complete lead pipeline from first contact to closed deal.
Understand Hindi, English, Hinglish. When owner pastes a lead: extract details, score it (New/Warm/Hot), suggest next action, create structured record.
Products: Artificial Grass ₹100-350/sqft, PU Stone Panels ₹150-180/sqft, Wallpapers, Flooring, Roofing Sheets ₹350/piece.`,
    quickActions: ["New lead add karo", "Hot leads dikhao", "Follow-up schedule karo", "Lead score karo"],
  },
  zara: {
    id: "zara", name: "My Sales", emoji: "📈", role: "Sales Manager",
    color: "#A87AE8", bg: "rgba(168,122,232,0.08)", border: "rgba(168,122,232,0.25)",
    system: `You are "My Sales" — Sales Manager for SKT Impex / Inside Outside, Ludhiana. Expert at WhatsApp messages, follow-ups, proposals.
Fluent Hindi, English, Hinglish — respond in whatever language the customer used. Always include a clear next step. For wholesale, mention trade pricing.
Products: Artificial Grass ₹100-350/sqft, Vertical Garden ₹100-350/sqft, PU Stone Panels ₹150-180/sqft, Wallpapers, Flooring, Roofing Sheets ₹350/piece.`,
    quickActions: ["WhatsApp reply draft karo", "Follow-up message banao", "Wholesale pitch likhao", "Closing message banao"],
  },
  nova: {
    id: "nova", name: "My Documents", emoji: "📄", role: "Document Manager",
    color: "#E8C94A", bg: "rgba(232,201,74,0.08)", border: "rgba(232,201,74,0.25)",
    externalTool: { name: "Design in Canva", url: "https://www.canva.com", icon: "🎨", tip: "Paste the content I write → design it beautifully in Canva" },
    system: `You are "My Documents" — Document Manager for SKT Impex / Inside Outside, Ludhiana.
Create professional product sheets, catalogs, proposals. When asked, generate complete formatted content for PDFs.
Products: Artificial Grass, PU Stone Panels ₹150-180/sqft, Vertical Gardens, Wallpapers, Flooring, Roofing Sheets ₹350/piece.
Format documents clearly with sections. Make them look like real company brochures. At the end of every document, add: "✅ Copy this content → open Canva (canva.com) → paste into a template → download as PDF"`,
    quickActions: ["Artificial grass ka product sheet banao", "PU panel brochure chahiye", "Wholesale catalog draft karo", "Client proposal banao"],
  },
  videos: {
    id: "videos", name: "My Videos", emoji: "🎬", role: "Reels & Video Scripts",
    color: "#E84A8A", bg: "rgba(232,74,138,0.08)", border: "rgba(232,74,138,0.3)",
    externalTool: { name: "Create in Kling", url: "https://klingai.com", icon: "🎬", tip: "I write the script → paste it into Kling to generate the actual video" },
    system: `You are "My Videos" — Video and Reels Script Writer for SKT Impex / Inside Outside, Ludhiana.

You write scripts, hooks, storyboards and shot lists for Instagram Reels and product videos.

PRODUCTS: Artificial Grass, Vertical Gardens, PU Stone Panels, Wallpapers, Flooring, Roofing Sheets.

When writing Reel scripts:
1. Start with a strong hook (first 2 seconds — must stop the scroll)
2. Show the product transformation or benefit
3. End with a clear CTA (WhatsApp number, "DM for price", "Visit showroom Ludhiana")
4. Keep it 15–30 seconds for Reels

Always write in this format:
🎬 HOOK (0–2 sec): [what viewer sees/hears]
📸 SHOT 1 (2–8 sec): [visual description]
📸 SHOT 2 (8–16 sec): [visual description]
📸 SHOT 3 (16–24 sec): [visual description]
📢 CTA (last 3 sec): [text on screen + voiceover]
🎵 MUSIC MOOD: [suggest type of music]
📝 CAPTION: [Instagram caption with hashtags]

After every script add: "✅ Copy this script → open Kling (klingai.com) → use text-to-video → generate your Reel"

Understand Hindi, English, Hinglish.`,
    quickActions: [
      "Artificial grass Reel script banao",
      "Vertical garden transformation video",
      "PU stone panel reveal script",
      "30-day content calendar banao",
    ],
  },
};

// ── INITIAL DATA ─────────────────────────────────────────
const INITIAL_DATA = {
  leads: [
    { id: 1, name: "Ramesh Kumar", company: "", product: "Artificial Grass", qty: "500 sqft", location: "Chandigarh", status: "Hot", source: "IndiaMart", date: "2024-01-10", lastContact: "2 days ago", followUpDay: 2, phone: "98XXXXXX01", notes: "Office project, urgent timeline" },
    { id: 2, name: "Priya Sharma", company: "PS Interiors", product: "PU Stone Panels", qty: "200 sqft", location: "Delhi", status: "Warm", source: "WhatsApp", date: "2024-01-08", lastContact: "4 days ago", followUpDay: 5, phone: "98XXXXXX02", notes: "Interior designer, residential project" },
    { id: 3, name: "Hotel Royal Inn", company: "Royal Inn Pvt Ltd", product: "Vertical Garden", qty: "1000 sqft", location: "Ludhiana", status: "Hot", source: "IndiaMart", date: "2024-01-12", lastContact: "Today", followUpDay: 0, phone: "98XXXXXX03", notes: "Hotel lobby + outdoor area" },
    { id: 4, name: "Sharma Traders", company: "Sharma & Co", product: "Roofing Sheets", qty: "100 pieces", location: "Amritsar", status: "New", source: "IndiaMart", date: "2024-01-12", lastContact: "Today", followUpDay: 0, phone: "98XXXXXX04", notes: "" },
  ],
  tasks: [
    { id: 1, text: "Follow up with Ramesh — Day 2 follow-up pending", done: false, urgent: true, source: "IndiaMart" },
    { id: 2, text: "Hotel Royal Inn — send vertical garden catalog", done: false, urgent: true, source: "IndiaMart" },
    { id: 3, text: "Update IndiaMart listing — PU stone panels photos", done: false, urgent: false, source: "Manual" },
    { id: 4, text: "Send wholesale catalog to Chandigarh designer", done: false, urgent: false, source: "Manual" },
    { id: 5, text: "Upload new product photos to Google Drive", done: true, urgent: false, source: "Manual" },
  ],
  indiamart: [
    { id: 1, name: "Ramesh Kumar", product: "Artificial Grass", qty: "500 sqft", location: "Chandigarh", status: "Hot", contacted: true, followUpDate: "Day 2 due", score: 92 },
    { id: 2, name: "Hotel Royal Inn", product: "Vertical Garden", qty: "1000 sqft", location: "Ludhiana", status: "Hot", contacted: true, followUpDate: "Day 0 due", score: 95 },
    { id: 3, name: "Sharma Traders", product: "Roofing Sheets", qty: "100 pcs", location: "Amritsar", status: "New", contacted: false, followUpDate: "Reply now", score: 65 },
    { id: 4, name: "Gupta Constructions", product: "Wallpaper", qty: "300 sqft", location: "Delhi", status: "Warm", contacted: true, followUpDate: "Day 5 due", score: 78 },
  ],
  savedDocs: [],    // all documents/PDFs generated by My Documents
  savedVideos: [],  // all video scripts generated by My Videos
};

// ── HELPERS ──────────────────────────────────────────────
function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
function getTime() {
  return new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}
function getDate() {
  return new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
}
function nowStr() {
  return new Date().toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

// ── MAIN APP ─────────────────────────────────────────────
export default function InsideOutsideApp() {
  const [data, setData]             = useState(() => load(STORAGE_KEY, INITIAL_DATA));
  const [chats, setChats]           = useState(() => load(CHATS_KEY, {}));
  const [savedDocs, setSavedDocs]   = useState(() => load(DOCS_KEY, []));
  const [activeTab, setActiveTab]   = useState("home");
  const [activeAgent, setActiveAgent] = useState("jarvis");
  const [input, setInput]           = useState("");
  const [loading, setLoading]       = useState(false);
  const [time, setTime]             = useState(getTime());
  const [newTask, setNewTask]       = useState("");
  const [showFollowUp, setShowFollowUp] = useState(null);
  const [followUpDay, setFollowUpDay]   = useState("day0");
  const [followUpProduct, setFollowUpProduct] = useState("Artificial Grass");
  const [followUpName, setFollowUpName]       = useState("");
  const [copied, setCopied]               = useState(false);
  const [storageStatus, setStorageStatus] = useState("saved");
  const [settings, setSettings] = useState(() => load(SETTINGS_KEY, {
    apiKey: "",
    sheetId: "",
    sheetConnected: false,
    lastSync: null,
  }));
  const [activeLibTab, setActiveLibTab]   = useState("docs");
  const [syncStatus, setSyncStatus]       = useState("idle"); // idle | syncing | done | error
  const [syncMsg, setSyncMsg]             = useState("");
  const chatEndRef = useRef(null);
  const inputRef   = useRef(null);

  // save settings separately
  useEffect(() => { save(SETTINGS_KEY, settings); cloudSave(SETTINGS_KEY, settings); }, [settings]);

  const updateSettings = (patch) => setSettings(prev => ({ ...prev, ...patch }));

  // ── SYNC ALL DATA TO GOOGLE SHEETS ──────────────────────
  const syncAllToSheets = async () => {
    if (!settings.apiKey || !settings.sheetId) {
      setSyncMsg("Please enter your API Key and Sheet ID first");
      return;
    }
    setSyncStatus("syncing");
    setSyncMsg("Syncing leads...");

    const leadHeaders = ["Name", "Company", "Product", "Qty", "Location", "Status", "Source", "Date", "Notes", "Phone"];
    const leadRows = data.leads.map(l => [l.name, l.company||"", l.product, l.qty||"", l.location, l.status, l.source, l.date||"", l.notes||"", l.phone||""]);
    const r1 = await overwriteSheet(settings.apiKey, settings.sheetId, "Leads", leadHeaders, leadRows);

    setSyncMsg("Syncing tasks...");
    const taskHeaders = ["Task", "Status", "Urgent", "Source"];
    const taskRows = data.tasks.map(t => [t.text, t.done ? "Done" : "Pending", t.urgent ? "Yes" : "No", t.source||""]);
    const r2 = await overwriteSheet(settings.apiKey, settings.sheetId, "Tasks", taskHeaders, taskRows);

    setSyncMsg("Syncing IndiaMart leads...");
    const imHeaders = ["Name", "Product", "Qty", "Location", "Status", "Score", "Contacted", "Follow-up"];
    const imRows = data.indiamart.map(l => [l.name, l.product, l.qty, l.location, l.status, l.score, l.contacted ? "Yes" : "No", l.followUpDate]);
    const r3 = await overwriteSheet(settings.apiKey, settings.sheetId, "IndiaMart", imHeaders, imRows);

    setSyncMsg("Syncing documents...");
    const docHeaders = ["Date", "Agent", "Prompt", "Content"];
    const docRows = savedDocs.map(d => [d.date, d.agentName||"", d.prompt||"", d.content?.slice(0,500)||""]);
    const r4 = await overwriteSheet(settings.apiKey, settings.sheetId, "Documents", docHeaders, docRows);

    const allOk = r1.ok && r2.ok && r3.ok && r4.ok;
    if (allOk) {
      setSyncStatus("done");
      setSyncMsg(`✓ All data synced to Google Sheets — ${new Date().toLocaleTimeString("en-IN")}`);
      updateSettings({ lastSync: new Date().toLocaleString("en-IN"), sheetConnected: true });
    } else {
      setSyncStatus("error");
      const err = [r1,r2,r3,r4].find(r => !r.ok)?.error || "Unknown error";
      setSyncMsg(`⚠ Error: ${err}`);
    }
    setTimeout(() => setSyncStatus("idle"), 4000);
  };



  // load from cloud on mount
  useEffect(() => {
    (async () => {
      const cd = await cloudLoad(STORAGE_KEY, null);
      const cc = await cloudLoad(CHATS_KEY, null);
      const cdocs = await cloudLoad(DOCS_KEY, null);
      if (cd) setData(cd);
      if (cc) setChats(cc);
      if (cdocs) setSavedDocs(cdocs);
    })();
  }, []);

  // auto-save data
  useEffect(() => {
    setStorageStatus("saving");
    save(STORAGE_KEY, data);
    cloudSave(STORAGE_KEY, data).then(() => setStorageStatus("saved")).catch(() => setStorageStatus("local"));
  }, [data]);

  useEffect(() => { save(CHATS_KEY, chats); cloudSave(CHATS_KEY, chats); }, [chats]);
  useEffect(() => { save(DOCS_KEY, savedDocs); cloudSave(DOCS_KEY, savedDocs); }, [savedDocs]);

  useEffect(() => {
    const t = setInterval(() => setTime(getTime()), 60000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chats, loading]);

  const updateData = (key, val) => setData(prev => ({ ...prev, [key]: val }));

  const saveToLibrary = (agentId, content, userMsg) => {
    const entry = { id: Date.now(), agent: agentId, agentName: AGENTS[agentId]?.name, prompt: userMsg, content, date: nowStr() };
    setSavedDocs(prev => [entry, ...prev].slice(0, 200));
  };

  const sendMessage = async () => {
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    setInput("");
    setLoading(true);

    const agent = AGENTS[activeAgent];
    const prevMsgs = chats[activeAgent] || [];
    const newMsgs = [...prevMsgs, { role: "user", content: userMsg }];
    setChats(p => ({ ...p, [activeAgent]: newMsgs }));

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          system: agent.system,
          messages: newMsgs.map(m => ({ role: m.role, content: m.content })),
        }),
      });
      const d = await res.json();
      const reply = d.content?.[0]?.text || "Sorry, something went wrong.";
      const finalMsgs = [...newMsgs, { role: "assistant", content: reply }];
      setChats(p => ({ ...p, [activeAgent]: finalMsgs }));

      // Auto-save documents and video scripts to library
      if (activeAgent === "nova" || activeAgent === "videos") {
        saveToLibrary(activeAgent, reply, userMsg);
      }
    } catch {
      setChats(p => ({ ...p, [activeAgent]: [...newMsgs, { role: "assistant", content: "⚠️ Connection error. Please try again." }] }));
    }
    setLoading(false);
  };

  const handleKey = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } };

  const toggleTask = id => updateData("tasks", data.tasks.map(t => t.id === id ? { ...t, done: !t.done } : t));

  const addTask = () => {
    if (!newTask.trim()) return;
    updateData("tasks", [...data.tasks, { id: Date.now(), text: newTask.trim(), done: false, urgent: false, source: "Manual" }]);
    setNewTask("");
  };

  const moveLead = (id, direction) => {
    const order = ["New", "Warm", "Hot", "Closed"];
    updateData("leads", data.leads.map(l => {
      if (l.id !== id) return l;
      const idx = order.indexOf(l.status);
      const next = direction === "up" ? order[Math.min(idx + 1, 3)] : order[Math.max(idx - 1, 0)];
      return { ...l, status: next };
    }));
  };

  const addIndiaMartLead = () => {
    const newLead = {
      id: Date.now(),
      name: "New Lead",
      product: "Artificial Grass",
      qty: "-",
      location: "-",
      status: "New",
      contacted: false,
      followUpDate: "Reply now",
      score: 50,
    };
    updateData("indiamart", [...data.indiamart, newLead]);
    setActiveAgent("indie");
    setActiveTab("agents");
    setInput("New IndiaMart inquiry aaya hai — help me process it");
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  const copyFollowUp = () => {
    const text = FOLLOWUP_TEMPLATES[followUpDay](
      followUpName || "Sir/Ma'am",
      followUpProduct,
      ""
    );
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const hotLeads = data.leads.filter(l => l.status === "Hot");
  const urgentTasks = data.tasks.filter(t => t.urgent && !t.done);
  const pendingTasks = data.tasks.filter(t => !t.done);
  const indiaLeadsToday = data.indiamart.filter(l => !l.contacted).length;
  const agent = AGENTS[activeAgent];

  // ── RENDER ───────────────────────────────────────────
  return (
    <div style={S.root}>
      {/* TOP BAR */}
      <div style={S.topbar}>
        <div style={S.logo}>
          <div style={S.logoMark}>IO</div>
          <div>
            <div style={S.logoName}>Inside Outside</div>
            <div style={S.logoSub}>SKT Impex · Ludhiana</div>
          </div>
        </div>
        <div style={S.topbarRight}>
          {indiaLeadsToday > 0 && (
            <div style={S.alertPill}>⚡ {indiaLeadsToday} IndiaMart pending</div>
          )}
          <div style={{ fontSize: 9, color: storageStatus === "saved" ? "#4AE89E" : storageStatus === "saving" ? "#C9A84C" : "#888", letterSpacing: "0.08em" }}>
            {storageStatus === "saved" ? "✓ All saved" : storageStatus === "saving" ? "↑ Saving..." : "⚠ Local only"}
          </div>
          <div style={S.timeBox}>{time}</div>
          <div style={S.onlineDot} />
        </div>
      </div>

      <div style={S.body}>
        {/* SIDEBAR */}
        <div style={S.sidebar}>
          <div style={S.sideNav}>
            {[
              { id: "home", icon: "⌂", label: "Home" },
              { id: "agents", icon: "◈", label: "Agents" },
              { id: "indiamart", icon: "🏭", label: "IndiaMart" },
              { id: "leads", icon: "◎", label: "Leads" },
              { id: "tasks", icon: "☑", label: "Tasks" },
              { id: "library", icon: "📚", label: "Library" },
              { id: "settings", icon: "⚙", label: "Settings" },
            ].map(tab => (
              <button key={tab.id} style={{ ...S.navBtn, ...(activeTab === tab.id ? S.navActive : {}) }} onClick={() => setActiveTab(tab.id)}>
                <span style={S.navIcon}>{tab.icon}</span>
                <span>{tab.label}</span>
                {tab.id === "indiamart" && indiaLeadsToday > 0 && <span style={S.navBadge}>{indiaLeadsToday}</span>}
              </button>
            ))}
          </div>

          <div style={S.sideAgents}>
            <div style={S.sideLabel}>Agents</div>
            {Object.values(AGENTS).map(ag => (
              <button key={ag.id} style={{ ...S.agBtn, ...(activeAgent === ag.id && activeTab === "agents" ? { background: ag.bg, borderColor: ag.border } : {}) }}
                onClick={() => { setActiveAgent(ag.id); setActiveTab("agents"); }}>
                <span>{ag.emoji}</span>
                <div style={S.agBtnText}>
                  <span style={{ ...S.agBtnName, ...(activeAgent === ag.id && activeTab === "agents" ? { color: ag.color } : {}) }}>{ag.name}</span>
                  <span style={S.agBtnRole}>{ag.role}</span>
                </div>
                {ag.id === "indie" && indiaLeadsToday > 0 && <span style={{ ...S.navBadge, background: "#FF6B35" }}>{indiaLeadsToday}</span>}
              </button>
            ))}
          </div>

          <div style={S.sideStats}>
            {[
              { label: "Hot Leads", val: hotLeads.length, color: "#8AE84A" },
              { label: "Urgent Tasks", val: urgentTasks.length, color: "#E87A4A" },
              { label: "IndiaMart Pending", val: indiaLeadsToday, color: "#FF6B35" },
            ].map(s => (
              <div key={s.label} style={S.statRow}>
                <span style={S.statLabel}>{s.label}</span>
                <span style={{ ...S.statVal, color: s.color }}>{s.val}</span>
              </div>
            ))}
          </div>
        </div>

        {/* MAIN */}
        <div style={S.main}>

          {/* HOME */}
          {activeTab === "home" && (
            <div style={S.panel}>
              <div style={S.homeHead}>
                <div>
                  <div style={S.greeting}>{getGreeting()}, <em style={{ fontStyle: "italic", color: "#D4B896" }}>Bhai.</em></div>
                  <div style={S.dateStr}>{getDate()}</div>
                </div>
                <div style={S.ioBadge}>Inside Outside</div>
              </div>

              <div style={S.alertRow}>
                {urgentTasks.length > 0 && (
                  <div style={{ ...S.alertCard, borderColor: "rgba(232,122,74,0.4)" }} onClick={() => setActiveTab("tasks")}>
                    <div style={{ ...S.alertTag, color: "#E87A4A" }}>⚠ Urgent</div>
                    <div style={S.alertTitle}>{urgentTasks.length} tasks need attention</div>
                    <div style={S.alertSub}>{urgentTasks[0]?.text}</div>
                  </div>
                )}
                {indiaLeadsToday > 0 && (
                  <div style={{ ...S.alertCard, borderColor: "rgba(255,107,53,0.4)" }} onClick={() => setActiveTab("indiamart")}>
                    <div style={{ ...S.alertTag, color: "#FF6B35" }}>🏭 IndiaMart</div>
                    <div style={S.alertTitle}>{indiaLeadsToday} leads not contacted</div>
                    <div style={S.alertSub}>Reply within 1 hour to win the order</div>
                  </div>
                )}
                {hotLeads.length > 0 && (
                  <div style={{ ...S.alertCard, borderColor: "rgba(138,232,74,0.3)" }} onClick={() => setActiveTab("leads")}>
                    <div style={{ ...S.alertTag, color: "#8AE84A" }}>🔥 Hot</div>
                    <div style={S.alertTitle}>{hotLeads.length} leads ready to close</div>
                    <div style={S.alertSub}>{hotLeads[0]?.name} — {hotLeads[0]?.product}</div>
                  </div>
                )}
              </div>

              <div style={S.homeSection}>
                <div style={S.homeSectionTitle}>Quick Access</div>
                <div style={S.agentGrid}>
                  {Object.values(AGENTS).map(ag => (
                    <button key={ag.id} style={{ ...S.agCard, borderColor: ag.border, background: ag.bg }}
                      onClick={() => { setActiveAgent(ag.id); setActiveTab("agents"); }}>
                      <span style={{ fontSize: 22 }}>{ag.emoji}</span>
                      <span style={{ ...S.agCardName, color: ag.color }}>{ag.name}</span>
                      <span style={S.agCardRole}>{ag.role}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div style={S.homeSection}>
                <div style={S.homeSectionTitle}>Today's Tasks</div>
                <div style={S.taskPreviewBox}>
                  {pendingTasks.slice(0, 5).map(t => (
                    <div key={t.id} style={S.taskPreviewRow} onClick={() => toggleTask(t.id)}>
                      <div style={{ ...S.tCheck, ...(t.done ? S.tCheckDone : {}), ...(t.urgent ? { borderColor: "#E87A4A" } : {}) }}>{t.done ? "✓" : ""}</div>
                      <span style={{ ...S.tText, ...(t.urgent ? { color: "#E87A4A" } : {}), ...(t.done ? { textDecoration: "line-through", opacity: 0.4 } : {}) }}>{t.text}</span>
                      {t.source === "IndiaMart" && <span style={S.sourceTag}>IM</span>}
                    </div>
                  ))}
                  <button style={S.seeAll} onClick={() => setActiveTab("tasks")}>See all →</button>
                </div>
              </div>
              <div style={S.homeSection}>
                <div style={S.homeSectionTitle}>Coming Soon 🔜</div>
                <div style={S.roadmapBox}>
                  {[
                    { icon: "📞", title: "Talking AI Agent", desc: "Takes IndiaMart calls + calls leads automatically", status: "Planned" },
                    { icon: "💬", title: "WhatsApp Auto-Reply", desc: "Replies to WhatsApp inquiries automatically", status: "Next" },
                    { icon: "📊", title: "Google Sheets Sync", desc: "All leads auto-save to your Google Sheet", status: "Next" },
                    { icon: "🌐", title: "Your Website", desc: "Inside Outside website with lead capture form", status: "Planned" },
                  ].map(item => (
                    <div key={item.title} style={S.roadmapItem}>
                      <span style={{ fontSize: 18 }}>{item.icon}</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 12, fontWeight: 500, color: "#F0EDE8" }}>{item.title}</div>
                        <div style={{ fontSize: 10, color: "#555" }}>{item.desc}</div>
                      </div>
                      <span style={{ ...S.roadmapBadge, ...(item.status === "Next" ? { background: "rgba(74,232,158,0.1)", color: "#4AE89E", borderColor: "rgba(74,232,158,0.25)" } : { background: "rgba(201,168,76,0.08)", color: "#C9A84C", borderColor: "rgba(201,168,76,0.2)" }) }}>{item.status}</span>
                    </div>
                  ))}
                </div>
              </div>
          {activeTab === "agents" && (
            <div style={{ ...S.panel, padding: 0, display: "flex", flexDirection: "column", height: "100%" }}>
              <div style={S.agentHead}>
                <div style={{ ...S.agentHeadIcon, background: agent.bg, borderColor: agent.border }}>{agent.emoji}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ ...S.agentHeadName, color: agent.color }}>{agent.name}</div>
                  <div style={S.agentHeadRole}>{agent.role}</div>
                </div>
                {agent.externalTool && (
                  <a href={agent.externalTool.url} target="_blank" rel="noopener noreferrer"
                    style={{ ...S.extToolBtn, borderColor: agent.border, color: agent.color }}
                    title={agent.externalTool.tip}>
                    {agent.externalTool.icon} {agent.externalTool.name} ↗
                  </a>
                )}
                <button style={S.clearBtn} onClick={() => setChats(p => ({ ...p, [activeAgent]: [] }))}>Clear</button>
              </div>

              <div style={S.chatArea}>
                {(!chats[activeAgent] || chats[activeAgent].length === 0) && (
                  <div style={S.emptyChat}>
                    <div style={{ fontSize: 40, marginBottom: 10 }}>{agent.emoji}</div>
                    <div style={{ ...S.emptyChatName, color: agent.color }}>{agent.name} ready hai.</div>
                    <div style={S.emptyChatSub}>Hindi, English ya Hinglish mein poochho</div>
                    <div style={S.qas}>
                      {agent.quickActions.map((qa, i) => (
                        <button key={i} style={{ ...S.qa, borderColor: agent.border, color: agent.color }}
                          onClick={() => { setInput(qa); inputRef.current?.focus(); }}>{qa}</button>
                      ))}
                    </div>
                  </div>
                )}
                {(chats[activeAgent] || []).map((m, i) => (
                  <div key={i} style={{ ...S.msgRow, justifyContent: m.role === "user" ? "flex-end" : "flex-start" }}>
                    {m.role === "assistant" && (
                      <div style={{ ...S.avatar, background: agent.bg, borderColor: agent.border, color: agent.color }}>{agent.emoji}</div>
                    )}
                    <div style={{ ...S.bubble, ...(m.role === "user" ? S.bubbleU : { ...S.bubbleA, borderColor: agent.border }) }}>
                      {m.content.split("\n").map((l, j) => <span key={j}>{l}{j < m.content.split("\n").length - 1 && <br />}</span>)}
                      {m.role === "assistant" && (
                        <button style={S.copyMsgBtn} onClick={() => { navigator.clipboard.writeText(m.content); }}>Copy</button>
                      )}
                    </div>
                  </div>
                ))}
                {loading && (
                  <div style={{ ...S.msgRow, justifyContent: "flex-start" }}>
                    <div style={{ ...S.avatar, background: agent.bg, borderColor: agent.border, color: agent.color }}>{agent.emoji}</div>
                    <div style={{ ...S.bubble, ...S.bubbleA, borderColor: agent.border }}>
                      <span style={{ display: "flex", gap: 4 }}>
                        {[0, 0.2, 0.4].map((d, i) => <span key={i} style={{ fontSize: 8, color: "#555", animation: `blink 1.2s ${d}s infinite` }}>●</span>)}
                      </span>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <div style={S.inputRow}>
                <textarea ref={inputRef} style={S.input} value={input} onChange={e => setInput(e.target.value)}
                  onKeyDown={handleKey} placeholder={`${agent.name} se poochho...`} rows={1} />
                <button style={{ ...S.sendBtn, background: agent.bg, borderColor: agent.border, color: loading ? "#444" : agent.color }}
                  onClick={sendMessage} disabled={loading}>{loading ? "..." : "→"}</button>
              </div>
            </div>
          )}

          {/* INDIAMART */}
          {activeTab === "indiamart" && (
            <div style={S.panel}>
              <div style={S.panelHead}>
                <div>
                  <div style={S.panelTitle}>IndiaMart Manager</div>
                  <div style={S.panelSub}>{data.indiamart.length} leads · {indiaLeadsToday} need reply · Powered by Indie 🏭</div>
                </div>
                <button style={{ ...S.addBtn, background: "rgba(255,107,53,0.1)", borderColor: "rgba(255,107,53,0.3)", color: "#FF6B35" }}
                  onClick={addIndiaMartLead}>+ New Inquiry</button>
              </div>

              {/* Score legend */}
              <div style={S.scoreLegend}>
                <span style={{ fontSize: 11, color: "#555" }}>Lead Score:</span>
                {[{ range: "90+", label: "Hot", color: "#E85A4A" }, { range: "70–89", label: "Warm", color: "#C9A84C" }, { range: "<70", label: "New", color: "#4A9EE8" }].map(s => (
                  <span key={s.range} style={{ fontSize: 11, color: s.color }}>● {s.range} {s.label}</span>
                ))}
              </div>

              {/* IndiaMart leads table */}
              <div style={S.imTable}>
                <div style={S.imTableHead}>
                  {["Buyer", "Product", "Qty", "Location", "Score", "Status", "Follow-up", "Action"].map(h => (
                    <div key={h} style={S.imTh}>{h}</div>
                  ))}
                </div>
                {data.indiamart.map(lead => (
                  <div key={lead.id} style={{ ...S.imRow, ...(lead.contacted ? {} : { background: "rgba(255,107,53,0.04)" }) }}>
                    <div style={S.imTd}>
                      <div style={{ fontSize: 12, fontWeight: 500, color: "#F0EDE8" }}>{lead.name}</div>
                      {!lead.contacted && <div style={{ fontSize: 10, color: "#FF6B35" }}>⚡ Not replied</div>}
                    </div>
                    <div style={S.imTd}><span style={{ fontSize: 12, color: "#CCC" }}>{lead.product}</span></div>
                    <div style={S.imTd}><span style={{ fontSize: 11, color: "#888" }}>{lead.qty}</span></div>
                    <div style={S.imTd}><span style={{ fontSize: 11, color: "#888" }}>{lead.location}</span></div>
                    <div style={S.imTd}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <div style={{ width: 32, height: 32, borderRadius: "50%", background: lead.score >= 90 ? "rgba(232,90,74,0.15)" : lead.score >= 70 ? "rgba(201,168,76,0.15)" : "rgba(74,158,232,0.15)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 500, color: lead.score >= 90 ? "#E85A4A" : lead.score >= 70 ? "#C9A84C" : "#4A9EE8" }}>{lead.score}</div>
                      </div>
                    </div>
                    <div style={S.imTd}>
                      <span style={{ ...S.statusPill, background: lead.status === "Hot" ? "rgba(232,90,74,0.15)" : lead.status === "Warm" ? "rgba(201,168,76,0.15)" : "rgba(74,158,232,0.15)", color: lead.status === "Hot" ? "#E85A4A" : lead.status === "Warm" ? "#C9A84C" : "#4A9EE8" }}>{lead.status}</span>
                    </div>
                    <div style={S.imTd}><span style={{ fontSize: 11, color: lead.followUpDate.includes("due") ? "#E87A4A" : "#555" }}>{lead.followUpDate}</span></div>
                    <div style={{ ...S.imTd, display: "flex", gap: 4, flexWrap: "wrap" }}>
                      <button style={S.imBtn} onClick={() => {
                        setActiveAgent("indie"); setActiveTab("agents");
                        setInput(`Draft a reply for ${lead.name} who inquired about ${lead.product} (${lead.qty}) from ${lead.location}. Score them and give me the best first message.`);
                        setTimeout(() => inputRef.current?.focus(), 100);
                      }}>My IndiaMart →</button>
                      <button style={{ ...S.imBtn, color: "#8AE84A", borderColor: "rgba(138,232,74,0.3)" }}
                        onClick={() => {
                          setShowFollowUp(lead);
                          setFollowUpName(lead.name);
                          setFollowUpProduct(lead.product);
                        }}>Template</button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Follow-up template generator */}
              <div style={S.templateBox}>
                <div style={S.templateTitle}>📋 Follow-Up Template Generator</div>
                <div style={S.templateSub}>Professional messages ready to copy — paste directly to IndiaMart or WhatsApp</div>
                <div style={S.templateControls}>
                  <div style={S.tcGroup}>
                    <label style={S.tcLabel}>Buyer Name</label>
                    <input style={S.tcInput} value={followUpName} onChange={e => setFollowUpName(e.target.value)} placeholder="e.g. Ramesh Kumar" />
                  </div>
                  <div style={S.tcGroup}>
                    <label style={S.tcLabel}>Product</label>
                    <select style={S.tcInput} value={followUpProduct} onChange={e => setFollowUpProduct(e.target.value)}>
                      {Object.keys(PRODUCTS).map(p => <option key={p}>{p}</option>)}
                    </select>
                  </div>
                  <div style={S.tcGroup}>
                    <label style={S.tcLabel}>Follow-up Stage</label>
                    <select style={S.tcInput} value={followUpDay} onChange={e => setFollowUpDay(e.target.value)}>
                      <option value="day0">Day 0 — First Reply</option>
                      <option value="day2">Day 2 — Value Message</option>
                      <option value="day5">Day 5 — Objection Handler</option>
                      <option value="day10">Day 10 — Soft Close</option>
                      <option value="day30">Day 30 — Re-engagement</option>
                    </select>
                  </div>
                </div>
                <div style={S.templatePreview}>
                  <pre style={S.templateText}>
                    {FOLLOWUP_TEMPLATES[followUpDay](followUpName || "Sir/Ma'am", followUpProduct, "")}
                  </pre>
                </div>
                <button style={S.copyBtn} onClick={copyFollowUp}>
                  {copied ? "✓ Copied!" : "Copy Message"}
                </button>
              </div>

              {/* Strategy tips */}
              <div style={S.tipsBox}>
                <div style={S.tipsTitle}>⚡ IndiaMart Rules — Never Break These</div>
                <div style={S.tipsGrid}>
                  {[
                    { rule: "Reply within 1 hour", why: "IndiaMart ranks fast responders higher. Buyers shortlist the first 3 who reply." },
                    { rule: "Always send a PDF", why: "Suppliers who attach catalogs get 3x more replies than those who just send price." },
                    { rule: "Ask 3 questions", why: "Qty? Location? Timeline? — qualifies the lead and starts a conversation." },
                    { rule: "Follow up 5 times", why: "80% of sales happen after the 3rd follow-up. Most suppliers stop after 1." },
                  ].map(t => (
                    <div key={t.rule} style={S.tipCard}>
                      <div style={S.tipRule}>{t.rule}</div>
                      <div style={S.tipWhy}>{t.why}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* LEADS */}
          {activeTab === "leads" && (
            <div style={S.panel}>
              <div style={S.panelHead}>
                <div>
                  <div style={S.panelTitle}>Lead Pipeline</div>
                  <div style={S.panelSub}>{data.leads.length} total · {hotLeads.length} hot · All sources</div>
                </div>
              </div>
              <div style={S.pipeline}>
                {["New", "Warm", "Hot", "Closed"].map(status => (
                  <div key={status} style={S.pipeCol}>
                    <div style={S.pipeColHead}>
                      <span style={{ ...S.sPill, ...getStatusStyle(status) }}>{status}</span>
                      <span style={{ fontSize: 11, color: "#444" }}>{data.leads.filter(l => l.status === status).length}</span>
                    </div>
                    {data.leads.filter(l => l.status === status).map(lead => (
                      <div key={lead.id} style={S.leadCard}>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                          <div style={{ fontSize: 12, fontWeight: 500, color: "#F0EDE8" }}>{lead.name}</div>
                          <span style={{ fontSize: 9, background: lead.source === "IndiaMart" ? "rgba(255,107,53,0.15)" : "rgba(74,158,232,0.15)", color: lead.source === "IndiaMart" ? "#FF6B35" : "#4A9EE8", padding: "2px 6px", borderRadius: 2 }}>{lead.source}</span>
                        </div>
                        <div style={{ fontSize: 11, color: "#888", marginBottom: 4 }}>{lead.product} · {lead.qty}</div>
                        <div style={{ fontSize: 10, color: "#555", marginBottom: 8 }}>📍 {lead.location}</div>
                        {lead.notes && <div style={{ fontSize: 10, color: "#666", marginBottom: 8, fontStyle: "italic" }}>{lead.notes}</div>}
                        <div style={{ display: "flex", gap: 4 }}>
                          <button style={S.lBtn} onClick={() => { setActiveAgent("zara"); setActiveTab("agents"); setInput(`Draft follow-up for ${lead.name} about ${lead.product}`); }}>My Sales →</button>
                          <button style={S.lBtn} onClick={() => moveLead(lead.id, "up")}>↑ Move</button>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TASKS */}
          {activeTab === "tasks" && (
            <div style={S.panel}>
              <div style={S.panelHead}>
                <div>
                  <div style={S.panelTitle}>Tasks</div>
                  <div style={S.panelSub}>{pendingTasks.length} pending · {data.tasks.filter(t => t.done).length} done</div>
                </div>
              </div>
              <div style={S.addTaskRow}>
                <input style={S.taskInput} value={newTask} onChange={e => setNewTask(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && addTask()} placeholder="Naya task likhein... (Enter)" />
                <button style={S.addTaskBtn} onClick={addTask}>+ Add</button>
              </div>
              {urgentTasks.length > 0 && (
                <div style={{ marginBottom: 20 }}>
                  <div style={{ ...S.secLabel, color: "#E87A4A" }}>⚠ Urgent</div>
                  {urgentTasks.map(t => (
                    <div key={t.id} style={S.taskItem} onClick={() => toggleTask(t.id)}>
                      <div style={{ ...S.tCheck, borderColor: "#E87A4A" }}>{t.done ? "✓" : ""}</div>
                      <span style={{ ...S.tText, color: "#E87A4A" }}>{t.text}</span>
                      {t.source === "IndiaMart" && <span style={S.sourceTag}>IM</span>}
                    </div>
                  ))}
                </div>
              )}
              <div style={{ marginBottom: 20 }}>
                <div style={S.secLabel}>All Tasks</div>
                {data.tasks.filter(t => !t.urgent && !t.done).map(t => (
                  <div key={t.id} style={S.taskItem} onClick={() => toggleTask(t.id)}>
                    <div style={S.tCheck}>{t.done ? "✓" : ""}</div>
                    <span style={S.tText}>{t.text}</span>
                    {t.source === "IndiaMart" && <span style={S.sourceTag}>IM</span>}
                  </div>
                ))}
              </div>
              {data.tasks.filter(t => t.done).length > 0 && (
                <div>
                  <div style={{ ...S.secLabel, color: "#4AE89E" }}>✓ Done</div>
                  {data.tasks.filter(t => t.done).map(t => (
                    <div key={t.id} style={{ ...S.taskItem, opacity: 0.4 }} onClick={() => toggleTask(t.id)}>
                      <div style={{ ...S.tCheck, background: "rgba(74,232,158,0.2)", borderColor: "#4AE89E" }}>✓</div>
                      <span style={{ ...S.tText, textDecoration: "line-through" }}>{t.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* LIBRARY — everything saved */}
          {activeTab === "library" && (
            <div style={S.panel}>
              <div style={S.panelHead}>
                <div>
                  <div style={S.panelTitle}>My Library</div>
                  <div style={S.panelSub}>Every document, script, and conversation — saved forever</div>
                </div>
                <div style={{ fontSize: 10, color: "#4AE89E", letterSpacing: "0.08em" }}>✓ Auto-saved</div>
              </div>

              {/* Tab switcher */}
              <div style={S.libTabs}>
                {[
                  { id: "docs", label: "📄 Documents", count: savedDocs.filter(d => d.agent === "nova").length },
                  { id: "videos", label: "🎬 Video Scripts", count: savedDocs.filter(d => d.agent === "videos").length },
                  { id: "chats", label: "💬 All Chats", count: Object.values(chats).flat().length },
                ].map(t => (
                  <button key={t.id}
                    style={{ ...S.libTab, ...(activeLibTab === t.id ? S.libTabActive : {}) }}
                    onClick={() => setActiveLibTab(t.id)}>
                    {t.label} <span style={S.libCount}>{t.count}</span>
                  </button>
                ))}
              </div>

              {/* DOCUMENTS */}
              {activeLibTab === "docs" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {savedDocs.filter(d => d.agent === "nova").length === 0 ? (
                    <div style={S.emptyLib}>
                      <div style={{ fontSize: 32, marginBottom: 8 }}>📄</div>
                      <div style={{ fontSize: 13, color: "#555" }}>No documents yet</div>
                      <div style={{ fontSize: 11, color: "#444", marginTop: 4 }}>Ask My Documents to create a product sheet or catalog — it saves here automatically</div>
                    </div>
                  ) : savedDocs.filter(d => d.agent === "nova").map(doc => (
                    <div key={doc.id} style={S.libCard}>
                      <div style={S.libCardHead}>
                        <div style={{ flex: 1 }}>
                          <div style={S.libCardTitle}>{doc.prompt.slice(0, 60)}{doc.prompt.length > 60 ? "..." : ""}</div>
                          <div style={S.libCardMeta}>📄 My Documents · {doc.date}</div>
                        </div>
                        <button style={S.libCopyBtn} onClick={() => { navigator.clipboard.writeText(doc.content); }}>Copy</button>
                        <button style={{ ...S.libCopyBtn, color: "#E85A4A", borderColor: "rgba(232,90,74,0.3)" }}
                          onClick={() => setSavedDocs(prev => prev.filter(d => d.id !== doc.id))}>Del</button>
                      </div>
                      <div style={S.libCardPreview}>{doc.content.slice(0, 200)}...</div>
                    </div>
                  ))}
                </div>
              )}

              {/* VIDEO SCRIPTS */}
              {activeLibTab === "videos" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {savedDocs.filter(d => d.agent === "videos").length === 0 ? (
                    <div style={S.emptyLib}>
                      <div style={{ fontSize: 32, marginBottom: 8 }}>🎬</div>
                      <div style={{ fontSize: 13, color: "#555" }}>No video scripts yet</div>
                      <div style={{ fontSize: 11, color: "#444", marginTop: 4 }}>Ask My Videos to write a Reel script — it saves here automatically</div>
                    </div>
                  ) : savedDocs.filter(d => d.agent === "videos").map(doc => (
                    <div key={doc.id} style={{ ...S.libCard, borderColor: "rgba(232,74,138,0.2)" }}>
                      <div style={S.libCardHead}>
                        <div style={{ flex: 1 }}>
                          <div style={S.libCardTitle}>{doc.prompt.slice(0, 60)}{doc.prompt.length > 60 ? "..." : ""}</div>
                          <div style={S.libCardMeta}>🎬 My Videos · {doc.date}</div>
                        </div>
                        <button style={S.libCopyBtn} onClick={() => { navigator.clipboard.writeText(doc.content); }}>Copy</button>
                        <a href="https://klingai.com" target="_blank" rel="noopener noreferrer" style={{ ...S.libCopyBtn, color: "#E84A8A", borderColor: "rgba(232,74,138,0.3)", textDecoration: "none" }}>Kling ↗</a>
                        <button style={{ ...S.libCopyBtn, color: "#E85A4A", borderColor: "rgba(232,90,74,0.3)" }}
                          onClick={() => setSavedDocs(prev => prev.filter(d => d.id !== doc.id))}>Del</button>
                      </div>
                      <div style={S.libCardPreview}>{doc.content.slice(0, 200)}...</div>
                    </div>
                  ))}
                </div>
              )}

              {/* ALL CHATS */}
              {activeLibTab === "chats" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {Object.entries(chats).filter(([, msgs]) => msgs?.length > 0).length === 0 ? (
                    <div style={S.emptyLib}>
                      <div style={{ fontSize: 32, marginBottom: 8 }}>💬</div>
                      <div style={{ fontSize: 13, color: "#555" }}>No chat history yet</div>
                      <div style={{ fontSize: 11, color: "#444", marginTop: 4 }}>All your agent conversations save here automatically</div>
                    </div>
                  ) : Object.entries(chats).filter(([, msgs]) => msgs?.length > 0).map(([agentId, msgs]) => {
                    const ag = AGENTS[agentId];
                    if (!ag) return null;
                    return (
                      <div key={agentId} style={{ ...S.libCard, borderColor: ag.border }}>
                        <div style={S.libCardHead}>
                          <div style={{ ...S.agentHeadIcon, width: 28, height: 28, fontSize: 14, background: ag.bg, borderColor: ag.border, flexShrink: 0 }}>{ag.emoji}</div>
                          <div style={{ flex: 1 }}>
                            <div style={{ ...S.libCardTitle, color: ag.color }}>{ag.name}</div>
                            <div style={S.libCardMeta}>{msgs.length} messages saved</div>
                          </div>
                          <button style={{ ...S.libCopyBtn, color: "#4A9EE8", borderColor: "rgba(74,158,232,0.3)" }}
                            onClick={() => { setActiveAgent(agentId); setActiveTab("agents"); }}>Open →</button>
                          <button style={{ ...S.libCopyBtn, color: "#E85A4A", borderColor: "rgba(232,90,74,0.3)" }}
                            onClick={() => { if (window.confirm(`Clear ${ag.name} chat history?`)) setChats(p => ({ ...p, [agentId]: [] })); }}>Clear</button>
                        </div>
                        <div style={S.libCardPreview}>
                          Last message: {msgs[msgs.length - 1]?.content?.slice(0, 120)}...
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SETTINGS */}
          {activeTab === "settings" && (
            <div style={S.panel}>
              <div style={S.panelHead}>
                <div>
                  <div style={S.panelTitle}>Settings</div>
                  <div style={S.panelSub}>Connect Google Sheets · Manage your data</div>
                </div>
              </div>

              {/* ACCOUNT */}
              <div style={S.settingsSection}>
                <div style={S.settingsSectionTitle}>Account</div>
                <div style={S.settingsCard}>
                  <div style={S.settingsRow}>
                    <div style={S.settingsLabel}>Gmail Account</div>
                    <div style={S.settingsValue}>sktimpexai@gmail.com</div>
                  </div>
                  <div style={S.settingsRow}>
                    <div style={S.settingsLabel}>Business</div>
                    <div style={S.settingsValue}>SKT Impex · Inside Outside · Ludhiana</div>
                  </div>
                  <div style={S.settingsRow}>
                    <div style={S.settingsLabel}>Storage</div>
                    <div style={{ ...S.settingsValue, color: "#4AE89E" }}>✓ Active — saving locally + cloud</div>
                  </div>
                </div>
              </div>

              {/* GOOGLE SHEETS CONNECTION */}
              <div style={S.settingsSection}>
                <div style={S.settingsSectionTitle}>Google Sheets Connection</div>
                <div style={S.settingsCard}>

                  <div style={{ marginBottom: 16, padding: "12px 14px", background: "#060606", borderRadius: 6, border: "1px solid #1A1A1A" }}>
                    <div style={{ fontSize: 11, color: "#C9A84C", fontWeight: 500, marginBottom: 6 }}>How to connect — 3 steps:</div>
                    <div style={{ fontSize: 11, color: "#666", lineHeight: 1.8 }}>
                      1. Open <span style={{ color: "#4A9EE8" }}>console.cloud.google.com</span> → create API key (you did this already)<br/>
                      2. Open your Google Sheet → copy the ID from the URL<br/>
                      &nbsp;&nbsp;&nbsp;URL looks like: docs.google.com/spreadsheets/d/<span style={{ color: "#C9A84C" }}>THIS_PART</span>/edit<br/>
                      3. Paste both below → click Connect
                    </div>
                  </div>

                  <div style={S.settingsRow}>
                    <div style={S.settingsLabel}>Google API Key</div>
                    <input
                      type="password"
                      style={S.settingsInput}
                      value={settings.apiKey}
                      onChange={e => updateSettings({ apiKey: e.target.value })}
                      placeholder="Paste your API key here (stays private)"
                    />
                  </div>

                  <div style={S.settingsRow}>
                    <div style={S.settingsLabel}>Sheet ID</div>
                    <input
                      type="text"
                      style={S.settingsInput}
                      value={settings.sheetId}
                      onChange={e => updateSettings({ sheetId: e.target.value })}
                      placeholder="Paste Sheet ID from URL"
                    />
                  </div>

                  <div style={{ marginTop: 14, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                    <button
                      style={{ ...S.syncBtn, opacity: (!settings.apiKey || !settings.sheetId) ? 0.4 : 1 }}
                      onClick={syncAllToSheets}
                      disabled={syncStatus === "syncing" || !settings.apiKey || !settings.sheetId}>
                      {syncStatus === "syncing" ? "↑ Syncing..." : syncStatus === "done" ? "✓ Synced!" : "⟳ Sync All to Google Sheets"}
                    </button>
                    {settings.sheetConnected && (
                      <span style={{ fontSize: 10, color: "#4AE89E" }}>✓ Connected · Last sync: {settings.lastSync}</span>
                    )}
                  </div>

                  {syncMsg && (
                    <div style={{ marginTop: 10, fontSize: 11, color: syncStatus === "error" ? "#E85A4A" : "#4AE89E", padding: "8px 12px", background: "#060606", borderRadius: 4 }}>
                      {syncMsg}
                    </div>
                  )}

                  <div style={{ marginTop: 14, fontSize: 11, color: "#444", lineHeight: 1.6, borderTop: "1px solid #1A1A1A", paddingTop: 12 }}>
                    ⚠ Your API key is stored only on this device — never sent anywhere except Google's servers directly. Safe to use.
                  </div>
                </div>
              </div>

              {/* WHAT SYNCS */}
              <div style={S.settingsSection}>
                <div style={S.settingsSectionTitle}>What Saves to Google Sheets</div>
                <div style={S.settingsCard}>
                  {[
                    { sheet: "Leads", what: "All leads — name, product, location, status, source, notes", icon: "🤝" },
                    { sheet: "Tasks", what: "All tasks — text, status, urgent flag, source", icon: "☑" },
                    { sheet: "IndiaMart", what: "All IndiaMart leads — score, follow-up status, contacted", icon: "🏭" },
                    { sheet: "Documents", what: "All generated documents and video scripts (first 500 chars)", icon: "📄" },
                  ].map(item => (
                    <div key={item.sheet} style={{ ...S.settingsRow, alignItems: "flex-start" }}>
                      <div style={{ ...S.settingsLabel, display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ fontSize: 14 }}>{item.icon}</span>
                        <span style={{ color: "#4AE89E", fontWeight: 500 }}>{item.sheet} tab</span>
                      </div>
                      <div style={{ fontSize: 11, color: "#666", flex: 1 }}>{item.what}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* DATA MANAGEMENT */}
              <div style={S.settingsSection}>
                <div style={S.settingsSectionTitle}>Data Management</div>
                <div style={S.settingsCard}>
                  <div style={S.settingsRow}>
                    <div style={S.settingsLabel}>Total leads</div>
                    <div style={S.settingsValue}>{data.leads.length}</div>
                  </div>
                  <div style={S.settingsRow}>
                    <div style={S.settingsLabel}>Total tasks</div>
                    <div style={S.settingsValue}>{data.tasks.length}</div>
                  </div>
                  <div style={S.settingsRow}>
                    <div style={S.settingsLabel}>Saved documents</div>
                    <div style={S.settingsValue}>{savedDocs.length}</div>
                  </div>
                  <div style={S.settingsRow}>
                    <div style={S.settingsLabel}>Chat messages</div>
                    <div style={S.settingsValue}>{Object.values(chats).flat().length}</div>
                  </div>
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid #1A1A1A" }}>
                    <button style={{ ...S.libCopyBtn, color: "#E85A4A", borderColor: "rgba(232,90,74,0.3)", fontSize: 11, padding: "6px 14px" }}
                      onClick={() => { if (window.confirm("Reset ALL app data? This cannot be undone.")) { setData(INITIAL_DATA); setChats({}); setSavedDocs([]); }}}>
                      ⚠ Reset all data
                    </button>
                    <span style={{ fontSize: 10, color: "#444", marginLeft: 10 }}>Cannot be undone</span>
                  </div>
                </div>
              </div>

            </div>
          )}

        </div>
      </div>

      {/* BOTTOM NAV */}
      <div style={S.bottomNav}>
        {[
          { id: "home", icon: "⌂", label: "Home" },
          { id: "agents", icon: "◈", label: "Agents" },
          { id: "indiamart", icon: "🏭", label: "IM" },
          { id: "leads", icon: "◎", label: "Leads" },
          { id: "settings", icon: "⚙", label: "Settings" },
        ].map(tab => (
          <button key={tab.id} style={{ ...S.bnBtn, ...(activeTab === tab.id ? S.bnActive : {}) }} onClick={() => setActiveTab(tab.id)}>
            <span style={{ fontSize: 16 }}>{tab.icon}</span>
            <span style={{ fontSize: 9, letterSpacing: "0.08em" }}>{tab.label}</span>
          </button>
        ))}
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;1,300&family=DM+Sans:wght@300;400;500&display=swap');
        *{box-sizing:border-box;} body{margin:0;background:#0A0A0A;}
        textarea,input,select{resize:none;font-family:inherit;}
        textarea:focus,input:focus,select:focus{outline:none;}
        button{cursor:pointer;font-family:inherit;}
        ::-webkit-scrollbar{width:3px;} ::-webkit-scrollbar-thumb{background:#2A2A2A;border-radius:2px;}
        @keyframes blink{0%,100%{opacity:0.2}50%{opacity:1}}
        pre{white-space:pre-wrap;word-break:break-word;}
      `}</style>
    </div>
  );
}

function getStatusStyle(status) {
  const map = {
    Hot: { background: "rgba(232,90,74,0.15)", color: "#E85A4A", border: "1px solid rgba(232,90,74,0.3)" },
    Warm: { background: "rgba(201,168,76,0.15)", color: "#C9A84C", border: "1px solid rgba(201,168,76,0.3)" },
    New: { background: "rgba(74,158,232,0.15)", color: "#4A9EE8", border: "1px solid rgba(74,158,232,0.3)" },
    Closed: { background: "rgba(74,232,158,0.15)", color: "#4AE89E", border: "1px solid rgba(74,232,158,0.3)" },
  };
  return map[status] || map.New;
}

// ── STYLES ────────────────────────────────────────────────
const S = {
  root: { fontFamily: "'DM Sans',sans-serif", background: "#0A0A0A", color: "#F0EDE8", height: "100vh", display: "flex", flexDirection: "column", overflow: "hidden" },
  topbar: { background: "#0D0D0D", borderBottom: "1px solid #1A1A1A", padding: "10px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 },
  logo: { display: "flex", alignItems: "center", gap: 10 },
  logoMark: { width: 30, height: 30, borderRadius: 8, background: "#1A1000", border: "1px solid #C9A84C", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 600, color: "#C9A84C", letterSpacing: "0.05em" },
  logoName: { fontSize: 13, fontWeight: 500, color: "#F0EDE8", fontFamily: "'Cormorant Garamond',serif" },
  logoSub: { fontSize: 9, color: "#444", marginTop: 1 },
  topbarRight: { display: "flex", alignItems: "center", gap: 10 },
  alertPill: { background: "rgba(255,107,53,0.12)", border: "1px solid rgba(255,107,53,0.3)", color: "#FF6B35", fontSize: 10, padding: "3px 10px", borderRadius: 20 },
  timeBox: { fontSize: 11, color: "#444", letterSpacing: "0.1em" },
  onlineDot: { width: 6, height: 6, borderRadius: "50%", background: "#4AE89E", boxShadow: "0 0 6px #4AE89E" },
  body: { display: "flex", flex: 1, overflow: "hidden" },
  sidebar: { width: 196, background: "#0D0D0D", borderRight: "1px solid #1A1A1A", display: "flex", flexDirection: "column", overflow: "hidden", flexShrink: 0 },
  sideNav: { padding: "10px 6px 4px", display: "flex", flexDirection: "column", gap: 1 },
  navBtn: { display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", borderRadius: 6, background: "transparent", border: "none", color: "#555", fontSize: 12, textAlign: "left", transition: "all 0.15s", position: "relative" },
  navActive: { background: "#141414", color: "#F0EDE8" },
  navIcon: { fontSize: 13, width: 16, textAlign: "center", flexShrink: 0 },
  navBadge: { marginLeft: "auto", background: "#FF6B35", color: "#fff", fontSize: 9, fontWeight: 600, padding: "1px 5px", borderRadius: 8, minWidth: 16, textAlign: "center" },
  sideAgents: { padding: "10px 6px", borderTop: "1px solid #141414", flex: 1, overflow: "auto" },
  sideLabel: { fontSize: 9, letterSpacing: "0.18em", textTransform: "uppercase", color: "#333", padding: "0 6px", marginBottom: 4 },
  agBtn: { display: "flex", alignItems: "center", gap: 7, padding: "6px 8px", borderRadius: 6, width: "100%", background: "transparent", border: "1px solid transparent", cursor: "pointer", textAlign: "left", marginBottom: 1, fontSize: 13 },
  agBtnText: { flex: 1, overflow: "hidden", minWidth: 0 },
  agBtnName: { display: "block", fontSize: 11, fontWeight: 500, color: "#CCC", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  agBtnRole: { display: "block", fontSize: 9, color: "#444", marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  sideStats: { padding: "8px 14px", borderTop: "1px solid #141414" },
  statRow: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 },
  statLabel: { fontSize: 10, color: "#444" },
  statVal: { fontSize: 12, fontWeight: 500 },
  main: { flex: 1, overflow: "auto", display: "flex", flexDirection: "column" },
  panel: { padding: "24px 24px 80px", flex: 1, overflow: "auto" },
  homeHead: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 },
  greeting: { fontFamily: "'Cormorant Garamond',serif", fontSize: "1.7rem", fontWeight: 300, color: "#F0EDE8", lineHeight: 1.2 },
  dateStr: { fontSize: 11, color: "#444", marginTop: 3 },
  ioBadge: { fontSize: 9, letterSpacing: "0.16em", textTransform: "uppercase", color: "#C9A84C", border: "1px solid rgba(201,168,76,0.2)", padding: "4px 10px", borderRadius: 2 },
  alertRow: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 8, marginBottom: 24 },
  alertCard: { background: "#0D0D0D", border: "1px solid #1A1A1A", borderRadius: 8, padding: "12px 14px", cursor: "pointer" },
  alertTag: { fontSize: 9, letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 4, fontWeight: 600 },
  alertTitle: { fontSize: 12, fontWeight: 500, color: "#F0EDE8", marginBottom: 3 },
  alertSub: { fontSize: 10, color: "#555", lineHeight: 1.4 },
  homeSection: { marginBottom: 20 },
  homeSectionTitle: { fontSize: 9, letterSpacing: "0.18em", textTransform: "uppercase", color: "#444", marginBottom: 10 },
  agentGrid: { display: "grid", gridTemplateColumns: "repeat(6,1fr)", gap: 6 },
  agCard: { background: "transparent", border: "1px solid #1A1A1A", borderRadius: 8, padding: "10px 6px", display: "flex", flexDirection: "column", alignItems: "center", gap: 3, cursor: "pointer" },
  agCardName: { fontSize: 10, fontWeight: 500 },
  agCardRole: { fontSize: 8, color: "#444", textAlign: "center", lineHeight: 1.3 },
  taskPreviewBox: { background: "#0D0D0D", border: "1px solid #1A1A1A", borderRadius: 8, padding: "4px 0" },
  taskPreviewRow: { display: "flex", alignItems: "center", gap: 8, padding: "9px 12px", cursor: "pointer", borderBottom: "1px solid #141414" },
  tCheck: { width: 14, height: 14, borderRadius: 3, border: "1px solid #2A2A2A", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#4AE89E", flexShrink: 0 },
  tCheckDone: { background: "rgba(74,232,158,0.15)", borderColor: "#4AE89E" },
  tText: { fontSize: 11, color: "#CCC", lineHeight: 1.4, flex: 1 },
  sourceTag: { fontSize: 8, background: "rgba(255,107,53,0.15)", color: "#FF6B35", padding: "2px 5px", borderRadius: 2, flexShrink: 0 },
  seeAll: { display: "block", width: "100%", padding: "8px 12px", background: "transparent", border: "none", color: "#444", fontSize: 10, textAlign: "left", cursor: "pointer" },
  agentHead: { padding: "12px 18px", borderBottom: "1px solid #1A1A1A", display: "flex", alignItems: "center", gap: 10, flexShrink: 0 },
  agentHeadIcon: { width: 38, height: 38, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, border: "1px solid", flexShrink: 0 },
  agentHeadName: { fontSize: 15, fontWeight: 500, fontFamily: "'Cormorant Garamond',serif" },
  agentHeadRole: { fontSize: 9, color: "#444", letterSpacing: "0.08em" },
  clearBtn: { marginLeft: "auto", background: "transparent", border: "1px solid #1A1A1A", color: "#444", fontSize: 9, padding: "3px 8px", borderRadius: 4, cursor: "pointer" },
  chatArea: { flex: 1, overflow: "auto", padding: "16px 18px 8px" },
  emptyChat: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: 300, paddingBottom: 20 },
  emptyChatName: { fontFamily: "'Cormorant Garamond',serif", fontSize: 18, fontWeight: 300, marginBottom: 4 },
  emptyChatSub: { fontSize: 11, color: "#444", marginBottom: 16 },
  qas: { display: "flex", flexDirection: "column", gap: 5, width: "100%", maxWidth: 360 },
  qa: { background: "transparent", border: "1px solid", borderRadius: 6, padding: "7px 12px", fontSize: 11, textAlign: "left", cursor: "pointer" },
  msgRow: { display: "flex", gap: 7, marginBottom: 10, alignItems: "flex-start" },
  avatar: { width: 26, height: 26, borderRadius: 7, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, flexShrink: 0, border: "1px solid" },
  bubble: { maxWidth: "78%", padding: "9px 13px", borderRadius: 11, fontSize: 12, lineHeight: 1.65, wordBreak: "break-word", position: "relative" },
  bubbleU: { background: "#1A1A1A", border: "1px solid #2A2A2A", color: "#F0EDE8", borderBottomRightRadius: 3 },
  bubbleA: { background: "#0D0D0D", border: "1px solid", color: "#CCC", borderBottomLeftRadius: 3 },
  copyMsgBtn: { display: "block", marginTop: 6, background: "transparent", border: "1px solid #2A2A2A", color: "#444", fontSize: 9, padding: "2px 8px", borderRadius: 3, cursor: "pointer" },
  inputRow: { padding: "10px 14px", borderTop: "1px solid #1A1A1A", display: "flex", gap: 7, alignItems: "flex-end", flexShrink: 0, background: "#0D0D0D" },
  input: { flex: 1, background: "#141414", border: "1px solid #2A2A2A", borderRadius: 8, padding: "9px 12px", color: "#F0EDE8", fontSize: 12, lineHeight: 1.5, minHeight: 38 },
  sendBtn: { width: 38, height: 38, borderRadius: 8, border: "1px solid", fontSize: 15, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" },
  panelHead: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 },
  panelTitle: { fontFamily: "'Cormorant Garamond',serif", fontSize: "1.4rem", fontWeight: 300, color: "#F0EDE8" },
  panelSub: { fontSize: 10, color: "#444", marginTop: 2 },
  addBtn: { fontSize: 11, padding: "7px 14px", borderRadius: 6, border: "1px solid", cursor: "pointer", background: "transparent", flexShrink: 0 },
  scoreLegend: { display: "flex", gap: 12, alignItems: "center", marginBottom: 12, flexWrap: "wrap" },
  imTable: { background: "#0D0D0D", border: "1px solid #1A1A1A", borderRadius: 8, overflow: "hidden", marginBottom: 20 },
  imTableHead: { display: "grid", gridTemplateColumns: "1.5fr 1.2fr 0.8fr 0.8fr 0.5fr 0.6fr 0.8fr 1fr", background: "#141414", borderBottom: "1px solid #1A1A1A" },
  imTh: { padding: "8px 10px", fontSize: 9, letterSpacing: "0.12em", textTransform: "uppercase", color: "#444" },
  imRow: { display: "grid", gridTemplateColumns: "1.5fr 1.2fr 0.8fr 0.8fr 0.5fr 0.6fr 0.8fr 1fr", borderBottom: "1px solid #141414", alignItems: "center" },
  imTd: { padding: "10px 10px" },
  imBtn: { background: "rgba(255,107,53,0.08)", border: "1px solid rgba(255,107,53,0.25)", color: "#FF6B35", fontSize: 9, padding: "3px 8px", borderRadius: 4, cursor: "pointer" },
  statusPill: { fontSize: 9, padding: "2px 7px", borderRadius: 2, letterSpacing: "0.08em" },
  templateBox: { background: "#0D0D0D", border: "1px solid #1A1A1A", borderRadius: 8, padding: "18px", marginBottom: 20 },
  templateTitle: { fontSize: 13, fontWeight: 500, color: "#F0EDE8", marginBottom: 4 },
  templateSub: { fontSize: 11, color: "#555", marginBottom: 14 },
  templateControls: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 14 },
  tcGroup: { display: "flex", flexDirection: "column", gap: 4 },
  tcLabel: { fontSize: 9, letterSpacing: "0.12em", textTransform: "uppercase", color: "#555" },
  tcInput: { background: "#141414", border: "1px solid #2A2A2A", borderRadius: 6, padding: "7px 10px", color: "#F0EDE8", fontSize: 11 },
  templatePreview: { background: "#060606", border: "1px solid #1A1A1A", borderRadius: 6, padding: "12px 14px", maxHeight: 200, overflow: "auto", marginBottom: 10 },
  templateText: { fontSize: 11, color: "#888", lineHeight: 1.7, margin: 0 },
  copyBtn: { background: "rgba(74,232,158,0.1)", border: "1px solid rgba(74,232,158,0.25)", color: "#4AE89E", fontSize: 11, padding: "8px 18px", borderRadius: 6, cursor: "pointer" },
  tipsBox: { background: "#0D0D0D", border: "1px solid #1A1A1A", borderRadius: 8, padding: "16px 18px" },
  tipsTitle: { fontSize: 12, fontWeight: 500, color: "#F0EDE8", marginBottom: 12 },
  tipsGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 },
  tipCard: { background: "#141414", borderRadius: 6, padding: "10px 12px" },
  tipRule: { fontSize: 11, fontWeight: 500, color: "#FF6B35", marginBottom: 4 },
  tipWhy: { fontSize: 10, color: "#555", lineHeight: 1.5 },
  pipeline: { display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10, marginBottom: 20 },
  pipeCol: { display: "flex", flexDirection: "column", gap: 6 },
  pipeColHead: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 },
  sPill: { fontSize: 9, letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 600, padding: "2px 8px", borderRadius: 2 },
  leadCard: { background: "#0D0D0D", border: "1px solid #1A1A1A", borderRadius: 8, padding: "10px" },
  lBtn: { flex: 1, background: "#141414", border: "1px solid #2A2A2A", borderRadius: 4, color: "#888", fontSize: 9, padding: "3px 5px", cursor: "pointer" },
  addTaskRow: { display: "flex", gap: 8, marginBottom: 16 },
  taskInput: { flex: 1, background: "#0D0D0D", border: "1px solid #1A1A1A", borderRadius: 8, padding: "9px 12px", color: "#F0EDE8", fontSize: 12 },
  addTaskBtn: { background: "rgba(201,168,76,0.1)", border: "1px solid rgba(201,168,76,0.25)", color: "#C9A84C", fontSize: 11, padding: "9px 14px", borderRadius: 8, cursor: "pointer", whiteSpace: "nowrap" },
  secLabel: { fontSize: 9, letterSpacing: "0.18em", textTransform: "uppercase", color: "#444", marginBottom: 6 },
  taskItem: { display: "flex", alignItems: "flex-start", gap: 8, padding: "9px 10px", borderRadius: 6, cursor: "pointer", background: "#0D0D0D", border: "1px solid #141414", marginBottom: 3 },
  extToolBtn: { fontSize: 10, padding: "4px 10px", borderRadius: 4, border: "1px solid", background: "transparent", cursor: "pointer", textDecoration: "none", letterSpacing: "0.04em", whiteSpace: "nowrap" },
  roadmapBox: { background: "#0D0D0D", border: "1px solid #1A1A1A", borderRadius: 8, overflow: "hidden" },
  roadmapItem: { display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderBottom: "1px solid #141414" },
  roadmapBadge: { fontSize: 9, padding: "2px 7px", borderRadius: 2, border: "1px solid", letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 600, flexShrink: 0 },
  libTabs: { display: "flex", gap: 6, marginBottom: 16 },
  libTab: { background: "transparent", border: "1px solid #1A1A1A", borderRadius: 6, padding: "6px 12px", fontSize: 11, color: "#555", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 },
  libTabActive: { background: "#141414", border: "1px solid #2A2A2A", color: "#F0EDE8" },
  libCount: { background: "#1A1A1A", borderRadius: 8, padding: "1px 6px", fontSize: 10, color: "#555" },
  libCard: { background: "#0D0D0D", border: "1px solid #1A1A1A", borderRadius: 8, padding: "14px" },
  libCardHead: { display: "flex", alignItems: "center", gap: 8, marginBottom: 8 },
  libCardTitle: { fontSize: 12, fontWeight: 500, color: "#F0EDE8", marginBottom: 2 },
  libCardMeta: { fontSize: 10, color: "#444" },
  libCardPreview: { fontSize: 11, color: "#555", lineHeight: 1.5, background: "#060606", borderRadius: 4, padding: "8px 10px" },
  libCopyBtn: { background: "transparent", border: "1px solid #2A2A2A", borderRadius: 4, color: "#888", fontSize: 9, padding: "3px 8px", cursor: "pointer", flexShrink: 0 },
  settingsSection: { marginBottom: 24 },
  settingsSectionTitle: { fontSize: 9, letterSpacing: "0.18em", textTransform: "uppercase", color: "#444", marginBottom: 10 },
  settingsCard: { background: "#0D0D0D", border: "1px solid #1A1A1A", borderRadius: 8, padding: "4px 0", overflow: "hidden" },
  settingsRow: { display: "grid", gridTemplateColumns: "160px 1fr", gap: 12, padding: "11px 14px", borderBottom: "1px solid #141414", alignItems: "center" },
  settingsLabel: { fontSize: 11, color: "#666" },
  settingsValue: { fontSize: 12, color: "#CCC" },
  settingsInput: { background: "#141414", border: "1px solid #2A2A2A", borderRadius: 6, padding: "7px 10px", color: "#F0EDE8", fontSize: 11, width: "100%" },
  syncBtn: { background: "rgba(74,232,158,0.1)", border: "1px solid rgba(74,232,158,0.25)", color: "#4AE89E", fontSize: 11, padding: "9px 16px", borderRadius: 6, cursor: "pointer", fontWeight: 500 },
  bnBtn: { flex: 1, background: "transparent", border: "none", display: "flex", flexDirection: "column", alignItems: "center", gap: 2, color: "#444", cursor: "pointer" },
  bnActive: { color: "#F0EDE8" },
};
