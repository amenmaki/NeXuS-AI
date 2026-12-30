import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Hammer,
  Sparkles,
  Play,
  RotateCcw,
  Download,
  Copy,
  Check,
  Smartphone,
  Tablet,
  Monitor,
  FileCode2,
  Plus,
  Trash2,
  Terminal,
  SlidersHorizontal,
  History,
  Maximize2,
  Minimize2,
  Loader2,
  AlertCircle,
  Code2,
  Eye,
  RotateCw,
  ArrowUpRight,
  Layers
} from 'lucide-react';

export interface BuildFile {
  name: string;
  language: string;
  content: string;
}

interface Checkpoint {
  id: string;
  label: string;
  timestamp: number;
  files: BuildFile[];
}

interface ConsoleEntry {
  level: 'log' | 'warn' | 'error';
  text: string;
  time: string;
}

const STORAGE_FILES_KEY = 'nexus_build_studio_files_v1';
const STORAGE_HISTORY_KEY = 'nexus_build_studio_history_v1';
export const LATEST_BUILD_HTML_KEY = 'nexus_latest_build_html';

const STARTER_TEMPLATES: Record<string, { label: string; files: BuildFile[] }> = {
  dashboard: {
    label: 'Dashboard',
    files: [
      {
        name: 'index.html',
        language: 'html',
        content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NeXuS App Preview</title>
</head>
<body>
  <div class="shell">
    <header class="top">
      <div>
        <h1>Pulse Board</h1>
        <p>Live interactive workspace built inside NeXuS</p>
      </div>
      <button id="addBtn" class="btn">+ Add Goal</button>
    </header>

    <section class="metrics">
      <div class="card"><span class="label">Active Tasks</span><strong id="mTotal">0</strong></div>
      <div class="card"><span class="label">Completed</span><strong id="mDone">0</strong></div>
      <div class="card"><span class="label">Completion</span><strong id="mRate">0%</strong></div>
    </section>

    <section class="list-wrap">
      <div class="row">
        <input id="taskInput" type="text" placeholder="Type a new goal and hit Enter..." />
        <button id="clearDone" class="btn ghost">Clear Done</button>
      </div>
      <ul id="taskList" class="tasks"></ul>
    </section>
  </div>
</body>
</html>`,
      },
      {
        name: 'styles.css',
        language: 'css',
        content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: system-ui, -apple-system, sans-serif;
  background: radial-gradient(circle at top, #172554, #090d1a 60%);
  color: #f8fafc;
  min-height: 100vh;
  padding: 20px;
}
.shell { max-width: 820px; margin: 0 auto; display: grid; gap: 18px; }
.top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }
.top h1 { font-size: 1.65rem; letter-spacing: -0.02em; }
.top p { color: #94a3b8; font-size: 0.88rem; margin-top: 2px; }
.metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
.card {
  background: rgba(15, 23, 42, 0.82);
  border: 1px solid rgba(56, 189, 248, 0.25);
  border-radius: 16px;
  padding: 16px;
  display: grid;
  gap: 6px;
}
.label { font-size: 0.75rem; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.06em; }
.card strong { font-size: 1.8rem; color: #38bdf8; }
.list-wrap {
  background: rgba(15, 23, 42, 0.82);
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 18px;
  padding: 16px;
  display: grid;
  gap: 12px;
}
.row { display: flex; gap: 8px; flex-wrap: wrap; }
input {
  flex: 1;
  min-width: 180px;
  background: #020617;
  color: #f8fafc;
  border: 1px solid #334155;
  border-radius: 12px;
  padding: 11px 14px;
  font-size: 0.95rem;
}
.btn {
  border: none;
  border-radius: 12px;
  padding: 10px 16px;
  font-weight: 700;
  cursor: pointer;
  background: linear-gradient(135deg, #06b6d4, #6366f1);
  color: #fff;
}
.btn.ghost { background: #1e293b; color: #cbd5e1; }
.tasks { list-style: none; display: grid; gap: 8px; }
.task {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  background: #0f172a; border: 1px solid #1e293b; border-radius: 12px; padding: 10px 14px;
}
.task.done span { text-decoration: line-through; color: #64748b; }
.task button { background: transparent; border: none; color: #fb7185; font-weight: 700; cursor: pointer; }`,
      },
      {
        name: 'app.js',
        language: 'js',
        content: `const tasks = [
  { id: 1, text: "Test phone, tablet & desktop screen sizes", done: true },
  { id: 2, text: "Describe a new feature in the prompt box", done: false },
  { id: 3, text: "Export or launch in Dev Portal Test Screen", done: false },
];

const list = document.getElementById("taskList");
const input = document.getElementById("taskInput");
const addBtn = document.getElementById("addBtn");
const clearDone = document.getElementById("clearDone");

function render() {
  list.innerHTML = "";
  tasks.forEach((t) => {
    const li = document.createElement("li");
    li.className = "task" + (t.done ? " done" : "");
    const left = document.createElement("label");
    left.style.cssText = "display:flex;align-items:center;gap:10px;cursor:pointer;flex:1;";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = t.done;
    cb.style.flex = "0";
    cb.style.minWidth = "auto";
    cb.onchange = () => { t.done = cb.checked; console.log("Toggled:", t.text); render(); };
    const span = document.createElement("span");
    span.textContent = t.text;
    left.append(cb, span);
    const del = document.createElement("button");
    del.textContent = "Remove";
    del.onclick = () => { const i = tasks.indexOf(t); if (i >= 0) tasks.splice(i, 1); render(); };
    li.append(left, del);
    list.appendChild(li);
  });

  const doneCount = tasks.filter((x) => x.done).length;
  document.getElementById("mTotal").textContent = String(tasks.length);
  document.getElementById("mDone").textContent = String(doneCount);
  document.getElementById("mRate").textContent = tasks.length
    ? Math.round((doneCount / tasks.length) * 100) + "%"
    : "0%";
}

function addGoal() {
  const txt = input.value.trim();
  if (!txt) { input.focus(); return; }
  tasks.unshift({ id: Date.now(), text: txt, done: false });
  input.value = "";
  console.log("Added goal:", txt);
  render();
}

addBtn.onclick = addGoal;
input.addEventListener("keydown", (e) => { if (e.key === "Enter") addGoal(); });
clearDone.onclick = () => {
  for (let i = tasks.length - 1; i >= 0; i--) {
    if (tasks[i].done) tasks.splice(i, 1);
  }
  render();
};

console.log("Pulse Board initialized successfully.");
render();`,
      },
    ],
  },
  calculator: {
    label: 'Calculator',
    files: [
      {
        name: 'index.html',
        language: 'html',
        content: `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>Glass Calc</title></head>
<body><div class="calc"><div id="display" class="display">0</div><div id="grid" class="grid"></div></div></body></html>`,
      },
      {
        name: 'styles.css',
        language: 'css',
        content: `*{box-sizing:border-box;margin:0;padding:0}
body{min-height:100vh;display:grid;place-items:center;background:#090e1a;font-family:system-ui,sans-serif;padding:16px}
.calc{width:min(340px,100%);background:#111827;border:1px solid #1e293b;border-radius:24px;padding:18px;box-shadow:0 24px 60px rgba(0,0,0,.5)}
.display{background:#020617;color:#38bdf8;font-size:2.2rem;font-weight:800;text-align:right;padding:18px;border-radius:16px;margin-bottom:14px;overflow:hidden;text-overflow:ellipsis}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
button{height:58px;border-radius:14px;border:none;font-size:1.1rem;font-weight:700;cursor:pointer;background:#1f2937;color:#f8fafc}
button.op{background:#4f46e5}button.eq{background:#06b6d4;color:#020617;grid-column:span 2}button.clr{background:#e11d48}`,
      },
      {
        name: 'app.js',
        language: 'js',
        content: `const keys=["C","(",")","/","7","8","9","*","4","5","6","-","1","2","3","+","0",".","="];
const grid=document.getElementById("grid"), disp=document.getElementById("display");
let expr="";
keys.forEach(k=>{
  const b=document.createElement("button"); b.textContent=k;
  if(["/","*","-","+"].includes(k)) b.className="op";
  if(k==="=") b.className="eq"; if(k==="C") b.className="clr";
  b.onclick=()=>{
    if(k==="C"){expr="";disp.textContent="0";return;}
    if(k==="="){
      try{const safe=expr.replace(/[^0-9+\\-*/().]/g,"");const v=Function('"use strict";return ('+safe+')')();expr=String(Number.isFinite(v)?v:0);disp.textContent=expr;}
      catch{disp.textContent="Error";expr="";}
      return;
    }
    expr+=k; disp.textContent=expr;
  };
  grid.appendChild(b);
});`,
      },
    ],
  },
  landing: {
    label: 'Landing Page',
    files: [
      {
        name: 'index.html',
        language: 'html',
        content: `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>Launch Page</title></head>
<body><main class="hero"><div class="chip">NEW RELEASE</div><h1>Design, Build &amp; Launch in Minutes</h1><p>Interactive web experiences engineered cleanly right inside your studio preview.</p><div class="cta"><button id="startBtn">Get Started</button><span id="msg"></span></div><div class="grid"><div class="tile"><h3>Fast Runtime</h3><p>Instant reload with live mobile &amp; desktop preview.</p></div><div class="tile"><h3>Clean Code</h3><p>Editable HTML, CSS &amp; JavaScript files ready to export.</p></div><div class="tile"><h3>Zero Setup</h3><p>Works directly in any modern phone, tablet, or browser.</p></div></div></main></body></html>`,
      },
      {
        name: 'styles.css',
        language: 'css',
        content: `*{box-sizing:border-box;margin:0;padding:0}
body{font-family:system-ui,sans-serif;background:linear-gradient(160deg,#020617,#1e1b4b);color:#f8fafc;min-height:100vh;padding:32px 20px}
.hero{max-width:900px;margin:0 auto;text-align:center;display:grid;gap:20px}
.chip{display:inline-block;margin:0 auto;padding:6px 12px;border-radius:999px;background:rgba(56,189,248,.16);color:#7dd3fc;font-weight:800;font-size:.72rem;letter-spacing:.1em}
h1{font-size:clamp(2rem,5vw,3.4rem);line-height:1.05;letter-spacing:-.03em}
p{color:#cbd5e1;font-size:1rem;max-width:580px;margin:0 auto}
.cta{display:flex;flex-direction:column;align-items:center;gap:10px}
button{padding:14px 28px;border-radius:14px;border:none;background:linear-gradient(135deg,#06b6d4,#8b5cf6);color:#fff;font-size:1rem;font-weight:800;cursor:pointer}
#msg{color:#34d399;font-weight:700;font-size:.9rem;min-height:1.2em}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;text-align:left;margin-top:16px}
.tile{background:rgba(15,23,42,.75);border:1px solid rgba(148,163,184,.2);border-radius:18px;padding:20px;display:grid;gap:8px}
.tile h3{color:#38bdf8}`,
      },
      {
        name: 'app.js',
        language: 'js',
        content: `let clicks=0;document.getElementById("startBtn").onclick=()=>{clicks++;document.getElementById("msg").textContent="Workspace ready! Launch click #"+clicks;console.log("Launch button clicked:",clicks);};`,
      },
    ],
  },
};

function assembleBundleHtml(files: BuildFile[], injectConsoleBridge = false): string {
  const htmlFile = files.find(f => f.name.toLowerCase().endsWith('.html')) || files[0];
  const cssContent = files
    .filter(f => f.name.toLowerCase().endsWith('.css'))
    .map(f => f.content)
    .join('\n\n');
  const jsContent = files
    .filter(f => f.name.toLowerCase().endsWith('.js'))
    .map(f => f.content)
    .join('\n\n');

  let doc = htmlFile?.content || '<!DOCTYPE html><html><body><h1>Empty Project</h1></body></html>';

  const bridgeScript = injectConsoleBridge
    ? `<script>
(function(){
  const send=(level,args)=>{
    try{
      const text=Array.from(args).map(a=>{
        if(typeof a==='string') return a;
        try{return JSON.stringify(a);}catch{return String(a);}
      }).join(' ');
      parent.postMessage({type:'nexus-build-console',level,text},'*');
    }catch{}
  };
  const origLog=console.log, origWarn=console.warn, origErr=console.error;
  console.log=function(){send('log',arguments);origLog.apply(console,arguments);};
  console.warn=function(){send('warn',arguments);origWarn.apply(console,arguments);};
  console.error=function(){send('error',arguments);origErr.apply(console,arguments);};
  window.addEventListener('error',function(e){send('error',[e.message+' (line '+(e.lineno||0)+')']);});
})();
</script>`
    : '';

  const styleTag = cssContent ? `<style>\n${cssContent}\n</style>` : '';
  const scriptTag = jsContent ? `<script>\ntry{\n${jsContent}\n}catch(err){console.error(err && err.message ? err.message : String(err));}\n</script>` : '';

  if (doc.includes('</head>')) {
    doc = doc.replace('</head>', `${bridgeScript}\n${styleTag}\n</head>`);
  } else {
    doc = `${bridgeScript}\n${styleTag}\n${doc}`;
  }

  if (doc.includes('</body>')) {
    doc = doc.replace('</body>', `${scriptTag}\n</body>`);
  } else {
    doc = `${doc}\n${scriptTag}`;
  }

  return doc;
}

interface BuildStudioTabProps {
  onOpenTestScreen?: () => void;
}

export const BuildStudioTab: React.FC<BuildStudioTabProps> = ({ onOpenTestScreen }) => {
  const [files, setFiles] = useState<BuildFile[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_FILES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return STARTER_TEMPLATES.dashboard.files;
  });

  const [activeFileName, setActiveFileName] = useState<string>(() => files[0]?.name || 'index.html');
  const [prompt, setPrompt] = useState('');
  const [isBuilding, setIsBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<string>('');
  const [suggestions, setSuggestions] = useState<string[]>([]);

  const [viewMode, setViewMode] = useState<'split' | 'code' | 'preview'>('split');
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'phone'>('desktop');
  const [landscape, setLandscape] = useState(false);
  const [fullscreenPreview, setFullscreenPreview] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const [showConsole, setShowConsole] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);

  const [systemRules, setSystemRules] = useState(
    'Make layouts crisp on mobile phones, tablets, and desktops with clean dark-mode contrast and smooth interactions.'
  );
  const [depthMode, setDepthMode] = useState<'fast' | 'balanced' | 'deep'>('balanced');
  const [temperature, setTemperature] = useState<number>(0.4);

  const [newFileName, setNewFileName] = useState('');
  const [copiedFile, setCopiedFile] = useState(false);
  const [exportedNote, setExportedNote] = useState<string | null>(null);

  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_HISTORY_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // Persist files & publish latest HTML for Dev Portal Test Screen
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FILES_KEY, JSON.stringify(files));
      localStorage.setItem(LATEST_BUILD_HTML_KEY, assembleBundleHtml(files, false));
    } catch {
      // ignore storage quota
    }
  }, [files]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(checkpoints.slice(0, 12)));
    } catch {
      // ignore
    }
  }, [checkpoints]);

  // Listen to live iframe console messages
  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.data?.type !== 'nexus-build-console') return;
      const now = new Date();
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      setConsoleLogs(prev => [
        ...prev.slice(-80),
        {
          level: ev.data.level === 'error' ? 'error' : ev.data.level === 'warn' ? 'warn' : 'log',
          text: String(ev.data.text || ''),
          time,
        },
      ]);
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const activeFile = files.find(f => f.name === activeFileName) || files[0];
  const srcDoc = useMemo(() => assembleBundleHtml(files, true), [files]);

  const pushCheckpoint = useCallback((label: string, snapshot: BuildFile[]) => {
    setCheckpoints(prev => [
      { id: `${Date.now()}`, label, timestamp: Date.now(), files: snapshot },
      ...prev.slice(0, 11),
    ]);
  }, []);

  const handleGenerate = async (overridePrompt?: string) => {
    const q = (overridePrompt ?? prompt).trim();
    if (!q || isBuilding) return;
    setBuildError(null);
    setIsBuilding(true);
    setConsoleLogs([]);

    try {
      pushCheckpoint(`Before: ${q.slice(0, 28)}`, files);
      const res = await fetch('/api/build-studio/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: q,
          files,
          systemRules,
          depthMode,
          temperature,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

      if (Array.isArray(data.files) && data.files.length > 0) {
        setFiles(data.files);
        setActiveFileName(data.files[0].name);
        setLastSummary(String(data.summary || 'App updated successfully.'));
        setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
        setRefreshTick(t => t + 1);
        if (!overridePrompt) setPrompt('');
      }
    } catch (err: any) {
      setBuildError(err?.message || 'Could not generate project files right now.');
    } finally {
      setIsBuilding(false);
    }
  };

  const handleUpdateFile = (content: string) => {
    setFiles(prev =>
      prev.map(f => (f.name === activeFile?.name ? { ...f, content } : f))
    );
  };

  const handleAddFile = () => {
    const clean = newFileName.trim().replace(/[^a-zA-Z0-9._-]/g, '');
    if (!clean) return;
    if (files.some(f => f.name.toLowerCase() === clean.toLowerCase())) {
      setActiveFileName(clean);
      setNewFileName('');
      return;
    }
    const ext = clean.split('.').pop()?.toLowerCase() || 'txt';
    setFiles(prev => [...prev, { name: clean, language: ext, content: '' }]);
    setActiveFileName(clean);
    setNewFileName('');
  };

  const handleDeleteFile = (name: string) => {
    if (files.length <= 1) return;
    const next = files.filter(f => f.name !== name);
    setFiles(next);
    if (activeFileName === name) setActiveFileName(next[0].name);
  };

  const handleLoadTemplate = (key: string) => {
    const tpl = STARTER_TEMPLATES[key];
    if (!tpl) return;
    pushCheckpoint(`Before template: ${tpl.label}`, files);
    setFiles(tpl.files.map(f => ({ ...f })));
    setActiveFileName(tpl.files[0].name);
    setConsoleLogs([]);
    setLastSummary(`Loaded ${tpl.label} template.`);
    setRefreshTick(t => t + 1);
  };

  const handleExportHtml = () => {
    const bundled = assembleBundleHtml(files, false);
    const blob = new Blob([bundled], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexus-app-build.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setExportedNote('Downloaded nexus-app-build.html');
    window.setTimeout(() => setExportedNote(null), 2200);
  };

  const handleCopyActiveFile = () => {
    if (!activeFile) return;
    navigator.clipboard.writeText(activeFile.content).catch(() => {});
    setCopiedFile(true);
    window.setTimeout(() => setCopiedFile(false), 1600);
  };

  const previewFrameStyle = useMemo<React.CSSProperties>(() => {
    if (device === 'desktop') return { width: '100%', height: '100%' };
    if (device === 'tablet') {
      return landscape
        ? { width: '100%', maxWidth: '920px', height: '640px' }
        : { width: '100%', maxWidth: '680px', height: '780px' };
    }
    return landscape
      ? { width: '100%', maxWidth: '720px', height: '380px' }
      : { width: '375px', maxWidth: '100%', height: '700px' };
  }, [device, landscape]);

  const errorCount = consoleLogs.filter(l => l.level === 'error').length;

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <div className="bg-white dark:bg-[#0d1425] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shrink-0">
              <Hammer className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                NeXuS Build Studio
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Build, edit, preview, debug, and export complete interactive apps live
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowSettings(s => !s)}
              className={`min-h-[36px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                showSettings
                  ? 'bg-indigo-600 text-white border-indigo-400'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Run Settings</span>
            </button>
            <button
              type="button"
              onClick={() => setShowHistory(h => !h)}
              className={`min-h-[36px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                showHistory
                  ? 'bg-indigo-600 text-white border-indigo-400'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>History ({checkpoints.length})</span>
            </button>
            <button
              type="button"
              onClick={handleExportHtml}
              className="min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export HTML</span>
            </button>
            {onOpenTestScreen && (
              <button
                type="button"
                onClick={onOpenTestScreen}
                className="min-h-[36px] px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Test Screen</span>
              </button>
            )}
          </div>
        </div>

        {/* Prompt Input Bar */}
        <form
          onSubmit={e => {
            e.preventDefault();
            void handleGenerate();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            placeholder="Describe any app, page, game, or change to build right now..."
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
          />
          <button
            type="submit"
            disabled={isBuilding || !prompt.trim()}
            className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:brightness-110 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
          >
            {isBuilding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{isBuilding ? 'Building App...' : 'Build with NeXuS'}</span>
          </button>
        </form>

        {/* Starter Templates + Quick Status */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-slate-500 dark:text-slate-400 font-semibold mr-1 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" /> Templates:
            </span>
            {Object.entries(STARTER_TEMPLATES).map(([key, tpl]) => (
              <button
                key={key}
                type="button"
                onClick={() => handleLoadTemplate(key)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
              >
                {tpl.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {exportedNote && (
              <span className="text-emerald-500 font-bold">{exportedNote}</span>
            )}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-lg border border-slate-200 dark:border-slate-800">
              {(['code', 'split', 'preview'] as const).map(vm => (
                <button
                  key={vm}
                  type="button"
                  onClick={() => setViewMode(vm)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer capitalize ${
                    viewMode === vm
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {vm === 'code' ? <Code2 className="w-3 h-3" /> : vm === 'preview' ? <Eye className="w-3 h-3" /> : <FileCode2 className="w-3 h-3" />}
                  <span>{vm}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Run Settings Drawer */}
        {showSettings && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="md:col-span-2 space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">System Instructions</label>
              <textarea
                rows={2}
                value={systemRules}
                onChange={e => setSystemRules(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-2">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">Thinking Depth</label>
                <div className="grid grid-cols-3 gap-1">
                  {(['fast', 'balanced', 'deep'] as const).map(d => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDepthMode(d)}
                      className={`py-1.5 rounded-lg text-[11px] font-bold capitalize border cursor-pointer ${
                        depthMode === d
                          ? 'bg-cyan-600 text-white border-cyan-400'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                  <span>Creativity</span>
                  <span className="font-mono">{temperature.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.2}
                  step={0.1}
                  value={temperature}
                  onChange={e => setTemperature(Number(e.target.value))}
                  className="w-full accent-cyan-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* Checkpoint History Drawer */}
        {showHistory && (
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 space-y-2 max-h-44 overflow-y-auto">
            {checkpoints.length === 0 ? (
              <p className="text-xs text-slate-500">No checkpoints saved yet. Every build auto-saves a restore point.</p>
            ) : (
              checkpoints.map(cp => (
                <div
                  key={cp.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 dark:text-slate-100 truncate">{cp.label}</div>
                    <div className="text-[10px] text-slate-500">{new Date(cp.timestamp).toLocaleTimeString()} · {cp.files.length} files</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFiles(cp.files.map(f => ({ ...f })));
                      setActiveFileName(cp.files[0]?.name || 'index.html');
                      setRefreshTick(t => t + 1);
                      setLastSummary(`Restored checkpoint: ${cp.label}`);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" /> Restore
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {buildError && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{buildError}</span>
          </div>
        )}

        {(lastSummary || suggestions.length > 0) && (
          <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-500/30 space-y-2 text-xs">
            {lastSummary && <p className="font-semibold text-slate-800 dark:text-slate-100">{lastSummary}</p>}
            {suggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((s, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => void handleGenerate(s)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-cyan-300 font-semibold cursor-pointer hover:bg-indigo-100 dark:hover:bg-slate-800"
                  >
                    + {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Editor + Live Preview Grid */}
      <div
        className={`grid gap-4 ${
          fullscreenPreview
            ? 'fixed inset-0 z-[80] bg-slate-950 p-3 grid-cols-1'
            : viewMode === 'split'
              ? 'grid-cols-1 xl:grid-cols-12'
              : 'grid-cols-1'
        }`}
      >
        {/* Code Editor Pane */}
        {!fullscreenPreview && viewMode !== 'preview' && (
          <div className={`${viewMode === 'split' ? 'xl:col-span-5' : ''} bg-white dark:bg-[#0d1425] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col shadow-xl min-h-[540px]`}>
            {/* File tabs */}
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0a1020] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {files.map(f => (
                <div
                  key={f.name}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold shrink-0 cursor-pointer border ${
                    f.name === activeFile?.name
                      ? 'bg-indigo-600 text-white border-indigo-400'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                  onClick={() => setActiveFileName(f.name)}
                >
                  <span>{f.name}</span>
                  {files.length > 1 && (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        handleDeleteFile(f.name);
                      }}
                      className="opacity-70 hover:opacity-100 cursor-pointer"
                      aria-label={`Delete ${f.name}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Add file + copy toolbar */}
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                <input
                  type="text"
                  value={newFileName}
                  onChange={e => setNewFileName(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') handleAddFile();
                  }}
                  placeholder="newfile.js"
                  className="w-32 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleAddFile}
                  className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white cursor-pointer"
                  title="Add file"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={handleCopyActiveFile}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold flex items-center gap-1 cursor-pointer"
              >
                {copiedFile ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedFile ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <textarea
              value={activeFile?.content || ''}
              onChange={e => handleUpdateFile(e.target.value)}
              spellCheck={false}
              className="flex-1 w-full p-4 bg-[#080d1a] text-cyan-100 font-mono text-xs leading-relaxed focus:outline-none resize-none min-h-[460px]"
            />
          </div>
        )}

        {/* Live Preview Pane */}
        {(fullscreenPreview || viewMode !== 'code') && (
          <div className={`${!fullscreenPreview && viewMode === 'split' ? 'xl:col-span-7' : ''} bg-white dark:bg-[#0d1425] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col shadow-xl min-h-[540px]`}>
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0a1020] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-slate-900 p-1 rounded-lg">
                {[
                  { id: 'desktop' as const, icon: <Monitor className="w-3.5 h-3.5" />, label: 'Desktop' },
                  { id: 'tablet' as const, icon: <Tablet className="w-3.5 h-3.5" />, label: 'Tablet' },
                  { id: 'phone' as const, icon: <Smartphone className="w-3.5 h-3.5" />, label: 'Phone' },
                ].map(d => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDevice(d.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                      device === d.id
                        ? 'bg-cyan-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {d.icon}
                    <span className="hidden sm:inline">{d.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {device !== 'desktop' && (
                  <button
                    type="button"
                    onClick={() => setLandscape(l => !l)}
                    title="Rotate Device"
                    className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setRefreshTick(t => t + 1)}
                  title="Run / Reload Preview"
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3 h-3" /> Run
                </button>
                <button
                  type="button"
                  onClick={() => setShowConsole(c => !c)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border cursor-pointer ${
                    errorCount > 0
                      ? 'bg-rose-500/20 border-rose-500/40 text-rose-500'
                      : showConsole
                        ? 'bg-indigo-600 text-white border-indigo-400'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-transparent'
                  }`}
                >
                  <Terminal className="w-3 h-3" />
                  <span>Console{consoleLogs.length > 0 ? ` (${consoleLogs.length})` : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreenPreview(f => !f)}
                  className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                  title={fullscreenPreview ? 'Exit Fullscreen' : 'Fullscreen Preview'}
                >
                  {fullscreenPreview ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-900/90 p-2 sm:p-4 flex items-center justify-center overflow-auto min-h-[460px]">
              <div
                style={previewFrameStyle}
                className={`bg-white transition-all duration-200 overflow-hidden shadow-2xl ${
                  device !== 'desktop' ? 'rounded-[24px] border-4 border-slate-700' : 'rounded-xl border border-slate-700/60'
                }`}
              >
                <iframe
                  key={refreshTick}
                  ref={iframeRef}
                  title="NeXuS Build Preview"
                  srcDoc={srcDoc}
                  sandbox="allow-scripts allow-forms allow-modals allow-pointer-lock"
                  className="w-full h-full border-0 bg-white"
                />
              </div>
            </div>

            {showConsole && (
              <div className="h-36 bg-[#050811] border-t border-slate-800 p-2.5 overflow-y-auto font-mono text-[11px] space-y-1">
                <div className="flex items-center justify-between text-slate-400 pb-1 border-b border-slate-800">
                  <span>Sandbox Console</span>
                  <button
                    type="button"
                    onClick={() => setConsoleLogs([])}
                    className="text-[10px] hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
                {consoleLogs.length === 0 ? (
                  <div className="text-slate-500">No console messages yet.</div>
                ) : (
                  consoleLogs.map((log, i) => (
                    <div
                      key={i}
                      className={
                        log.level === 'error'
                          ? 'text-rose-400'
                          : log.level === 'warn'
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                      }
                    >
                      <span className="text-slate-500 mr-2">{log.time}</span>
                      <span>{log.text}</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
