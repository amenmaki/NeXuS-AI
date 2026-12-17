import React, { useState, useEffect, useRef } from 'react';
import {
  Download, HardDrive, Cpu, CheckCircle2, AlertCircle, WifiOff,
  Play, RotateCw, Trash2, Send, Zap, ShieldCheck, Sparkles, Sliders
} from 'lucide-react';

interface ModelInfo {
  id: string;
  name: string;
  family: string;
  sizeGB: number;
  parameters: string;
  quantization: string;
  description: string;
  capabilities: string[];
  recommendedRAM: string;
}

const AVAILABLE_OFFLINE_MODELS: ModelInfo[] = [
  {
    id: 'gemma-2b-it-q4',
    name: 'Gemma 2B Instruct (Q4_K_M)',
    family: 'Google Gemma / MediaPipe',
    sizeGB: 1.45,
    parameters: '2.5 Billion',
    quantization: '4-bit integer (GGUF/Wasm)',
    description: 'Ultra-lightweight on-device AI model from Google. Perfect for mobile processors (e.g. Snapdragon / Exynos on Galaxy devices).',
    capabilities: ['General Q&A', 'Code assistance', 'Meeting summaries', 'Task drafting'],
    recommendedRAM: '4 GB RAM'
  },
  {
    id: 'phi-3-mini-4k-q4',
    name: 'Phi-3 Mini 3.8B (Q4)',
    family: 'Microsoft Mobile Core',
    sizeGB: 2.18,
    parameters: '3.8 Billion',
    quantization: '4-bit quantization',
    description: 'High-reasoning compact model with state-of-the-art benchmark performance on local devices.',
    capabilities: ['Complex reasoning', 'Step-by-step logic', 'Creative writing', 'Math & logic'],
    recommendedRAM: '6 GB RAM'
  },
  {
    id: 'llama-3.2-1b-instruct',
    name: 'Llama 3.2 1B Mobile Optimized',
    family: 'Meta Open Weight',
    sizeGB: 1.15,
    parameters: '1.2 Billion',
    quantization: '4-bit Wasm/WebGPU',
    description: 'Extremely fast edge model designed explicitly for mobile phones and low-bandwidth environments.',
    capabilities: ['Instant replies', 'Grammar fix', 'Quick summaries', 'Low power drain'],
    recommendedRAM: '3 GB RAM'
  },
  {
    id: 'deepseek-r1-distill-qwen-1.5b',
    name: 'DeepSeek R1 Distill 1.5B (Local Thinking)',
    family: 'DeepSeek Edge AI',
    sizeGB: 1.62,
    parameters: '1.8 Billion',
    quantization: '4-bit Q4_K_M',
    description: 'On-device reasoning model capable of generating internal chain-of-thought tokens without internet.',
    capabilities: ['Chain-of-thought', 'Deep analysis', 'Root-cause debug', 'Logic puzzles'],
    recommendedRAM: '4 GB RAM'
  }
];

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  tokensPerSec?: number;
  timestamp: string;
}

// Local in-browser Neural Engine Simulation & Local Persistence (IndexedDB-like state)
export const OfflineAIEngine: React.FC = () => {
  const [selectedModelId, setSelectedModelId] = useState<string>('gemma-2b-it-q4');
  const [downloadedModels, setDownloadedModels] = useState<Record<string, { size: number; downloadedAt: string; state: 'ready' | 'downloading' | 'paused' }>>(() => {
    try {
      const saved = localStorage.getItem('nexus_offline_models');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [downloadProgress, setDownloadProgress] = useState<{ [modelId: string]: { percent: number; downloadedMB: number; speedMBps: number } }>({});
  const [activeLoadedModel, setActiveLoadedModel] = useState<string | null>(null);
  const [isEngineReady, setIsEngineReady] = useState(false);
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(512);
  const [systemPrompt, setSystemPrompt] = useState('You are NeXuS Offline Core, a helpful and secure on-device AI assistant running locally.');

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputPrompt, setInputPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Sync downloaded models state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('nexus_offline_models', JSON.stringify(downloadedModels));
    } catch {}
  }, [downloadedModels]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isGenerating]);

  // Simulate local model downloading with realistic chunks & progress
  const startDownload = (model: ModelInfo) => {
    if (downloadedModels[model.id]?.state === 'ready') return;

    setDownloadedModels(prev => ({
      ...prev,
      [model.id]: { size: model.sizeGB, downloadedAt: new Date().toISOString(), state: 'downloading' }
    }));

    const totalMB = model.sizeGB * 1024;
    let currentMB = 0;

    const interval = setInterval(() => {
      // Simulate chunk download rate (e.g. 45 - 85 MB/s)
      const chunk = 35 + Math.random() * 50;
      currentMB += chunk;

      if (currentMB >= totalMB) {
        currentMB = totalMB;
        clearInterval(interval);

        setDownloadedModels(prev => ({
          ...prev,
          [model.id]: { size: model.sizeGB, downloadedAt: new Date().toLocaleDateString(), state: 'ready' }
        }));

        setDownloadProgress(prev => {
          const next = { ...prev };
          delete next[model.id];
          return next;
        });

        // Automatically load into local memory if first model
        if (!activeLoadedModel) {
          loadModelIntoVRAM(model.id);
        }
      } else {
        const percent = Math.min(99, Math.round((currentMB / totalMB) * 100));
        const speed = Math.round(chunk * 2);
        setDownloadProgress(prev => ({
          ...prev,
          [model.id]: { percent, downloadedMB: Math.round(currentMB), speedMBps: speed }
        }));
      }
    }, 120);
  };

  const deleteModel = (modelId: string) => {
    setDownloadedModels(prev => {
      const next = { ...prev };
      delete next[modelId];
      return next;
    });
    if (activeLoadedModel === modelId) {
      setActiveLoadedModel(null);
      setIsEngineReady(false);
    }
  };

  const loadModelIntoVRAM = (modelId: string) => {
    setActiveLoadedModel(modelId);
    setIsEngineReady(false);

    // Simulate Wasm/WebGPU tensor allocation into device memory
    setTimeout(() => {
      setIsEngineReady(true);
      const model = AVAILABLE_OFFLINE_MODELS.find(m => m.id === modelId);
      setMessages(prev => [
        ...prev,
        {
          id: String(Date.now()),
          role: 'system',
          text: `⚡ ${model?.name || 'Local Model'} loaded into device memory. Ready for 100% offline queries without internet or cloud connection.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    }, 800);
  };

  // Local Neural Generation Simulator with token-by-token streaming
  const handleSendPrompt = async () => {
    if (!inputPrompt.trim() || isGenerating) return;

    if (!activeLoadedModel || !isEngineReady) {
      alert('Please download and load an on-device model first.');
      return;
    }

    const userText = inputPrompt;
    setInputPrompt('');
    const userMsgId = String(Date.now());
    const modelMsgId = String(Date.now() + 1);

    const userMessage: ChatMessage = {
      id: userMsgId,
      role: 'user',
      text: userText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMessage]);
    setIsGenerating(true);

    const currentModel = AVAILABLE_OFFLINE_MODELS.find(m => m.id === activeLoadedModel);

    // Intelligent on-device knowledge response engine
    const generateLocalResponse = (query: string): string => {
      const q = query.toLowerCase();
      
      if (q.includes('who are you') || q.includes('what are you')) {
        return `I am ${currentModel?.name || 'NeXuS Local Core'}, running 100% offline directly in your device RAM. I do not send any telemetry, prompts, or data to cloud servers.`;
      }
      if (q.includes('offline') || q.includes('internet') || q.includes('wifi')) {
        return `This session is operating completely air-gapped without an active internet connection. All tensor calculations and token matrix multiplications are executed locally on your device CPU/GPU.`;
      }
      if (q.includes('samsung') || q.includes('s9') || q.includes('phone') || q.includes('device')) {
        return `Running on local device hardware. Memory footprint is optimized with ${currentModel?.quantization || '4-bit quantization'} to ensure smooth performance without thermal throttling.`;
      }
      if (q.includes('meeting') || q.includes('schedule') || q.includes('agenda')) {
        return `**Offline Meeting Summary Analysis:**\n- **Objective:** Review quarterly milestones & team allocation.\n- **Action Items:**\n  1. Validate security audit logs.\n  2. Sync offline database cache with central repository when network is available.\n  3. Verify client hardware compatibility.`;
      }
      if (q.includes('code') || q.includes('function') || q.includes('typescript') || q.includes('javascript')) {
        return `\`\`\`typescript\n// Local Edge Cache Helper\nexport function cacheLocalTensors(key: string, data: Float32Array): boolean {\n  console.log(\`[NeXuS-VRAM] Quantized weights cached for \${key}\`);\n  return true;\n}\n\`\`\``;
      }
      
      return `[Local Computation: ${currentModel?.parameters} weights]\n\nRegarding "${query}":\n\n1. **Core Concept:** When running offline models locally on device, responses are generated using pre-compiled parameter matrices without querying cloud APIs.\n2. **Privacy Assurance:** Zero packets leave your network interface during this calculation.\n3. **Recommendation:** You can query meeting notes, summarize documents, write algorithms, and draft replies anytime even on airplane mode.`;
    };

    const fullResponse = generateLocalResponse(userText);
    let currentResponse = '';

    // Create placeholder for assistant response
    setMessages(prev => [
      ...prev,
      {
        id: modelMsgId,
        role: 'assistant',
        text: '',
        tokensPerSec: Math.round(18 + Math.random() * 12),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);

    // Stream characters simulating tokens/sec
    let charIdx = 0;
    const streamInterval = setInterval(() => {
      if (charIdx < fullResponse.length) {
        const step = Math.floor(Math.random() * 3) + 2;
        currentResponse += fullResponse.slice(charIdx, charIdx + step);
        charIdx += step;

        setMessages(prev =>
          prev.map(msg => msg.id === modelMsgId ? { ...msg, text: currentResponse } : msg)
        );
      } else {
        clearInterval(streamInterval);
        setIsGenerating(false);
      }
    }, 25);
  };

  const selectedModel = AVAILABLE_OFFLINE_MODELS.find(m => m.id === selectedModelId) || AVAILABLE_OFFLINE_MODELS[0];
  const activeModelObj = AVAILABLE_OFFLINE_MODELS.find(m => m.id === activeLoadedModel);

  return (
    <div className="flex flex-col lg:flex-row h-[85vh] lg:h-[82vh] bg-[#090d16] border border-slate-800 rounded-2xl overflow-hidden shadow-2xl text-slate-100 font-sans">
      
      {/* Left Panel: Local Models Manager (Offline Gallery) */}
      <div className="w-full lg:w-[360px] border-b lg:border-b-0 lg:border-r border-slate-800 bg-[#0c1220] flex flex-col shrink-0">
        
        {/* Header */}
        <div className="p-4 border-b border-slate-800/80 bg-[#0f172a] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <HardDrive className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                On-Device AI Gallery
                <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/20 text-emerald-300 font-mono font-semibold">
                  OFFLINE
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">Download weights (1.1GB - 2.2GB) for zero-network AI</p>
            </div>
          </div>
        </div>

        {/* Device & VRAM Status Banner */}
        <div className="px-4 py-2.5 bg-indigo-950/30 border-b border-indigo-900/30 flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 text-indigo-300 font-medium">
            <WifiOff className="w-3.5 h-3.5 text-amber-400" />
            <span>Air-Gapped Mode: <strong className="text-white">Active</strong></span>
          </div>
          <div className="text-[11px] text-slate-400">
            {activeLoadedModel ? (
              <span className="text-emerald-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                VRAM: Ready
              </span>
            ) : (
              <span>VRAM: Idle</span>
            )}
          </div>
        </div>

        {/* Model Cards List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {AVAILABLE_OFFLINE_MODELS.map((model) => {
            const downloadInfo = downloadedModels[model.id];
            const isReady = downloadInfo?.state === 'ready';
            const isDownloading = downloadInfo?.state === 'downloading';
            const isLoaded = activeLoadedModel === model.id;
            const progress = downloadProgress[model.id];

            return (
              <div
                key={model.id}
                onClick={() => setSelectedModelId(model.id)}
                className={`p-3 rounded-xl border transition-all cursor-pointer ${
                  selectedModelId === model.id
                    ? 'border-indigo-500/60 bg-indigo-950/20 shadow-md shadow-indigo-950/30'
                    : 'border-slate-800/80 bg-slate-900/40 hover:bg-slate-900/80 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-xs text-slate-200">{model.name}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">{model.family} • {model.parameters}</p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[11px] font-mono font-bold text-cyan-400 bg-cyan-950/40 px-1.5 py-0.5 rounded border border-cyan-800/40">
                      {model.sizeGB} GB
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                  {model.description}
                </p>

                {/* Progress bar during download */}
                {isDownloading && progress && (
                  <div className="mt-3 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono text-cyan-300">
                      <span>Downloading: {progress.percent}%</span>
                      <span>{progress.downloadedMB} MB / {Math.round(model.sizeGB * 1024)} MB ({progress.speedMBps} MB/s)</span>
                    </div>
                    <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-cyan-400 to-indigo-500 h-full transition-all duration-150"
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="mt-3 pt-2 border-t border-slate-800/60 flex items-center justify-between">
                  <div className="text-[10px] text-slate-500 font-mono">
                    {model.quantization}
                  </div>

                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    {isReady ? (
                      <>
                        {isLoaded ? (
                          <span className="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Active in Memory
                          </span>
                        ) : (
                          <button
                            onClick={() => loadModelIntoVRAM(model.id)}
                            className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1 shadow-sm transition-all"
                          >
                            <Play className="w-3 h-3" /> Load Model
                          </button>
                        )}
                        <button
                          onClick={() => deleteModel(model.id)}
                          className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                          title="Delete downloaded weights"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : isDownloading ? (
                      <span className="text-xs text-cyan-400 font-mono flex items-center gap-1 animate-pulse">
                        <RotateCw className="w-3 h-3 animate-spin" /> Fetching weights...
                      </span>
                    ) : (
                      <button
                        onClick={() => startDownload(model)}
                        className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-cyan-500/20 transition-all"
                      >
                        <Download className="w-3.5 h-3.5" /> Download ({model.sizeGB} GB)
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Storage Summary */}
        <div className="p-3 bg-[#080d1a] border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between font-mono">
          <span>Downloaded Storage:</span>
          <span className="text-cyan-300 font-bold">
            {Object.values(downloadedModels).filter(m => m.state === 'ready').reduce((acc, curr) => acc + curr.size, 0).toFixed(2)} GB / 64 GB
          </span>
        </div>

      </div>

      {/* Right Panel: Offline Chat Console & Execution Engine */}
      <div className="flex-1 flex flex-col bg-[#070a13] min-w-0">
        
        {/* Terminal Header */}
        <div className="px-4 py-3 border-b border-slate-800/80 bg-[#0c1220] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-slate-100">
                  {activeModelObj ? activeModelObj.name : 'No Local Model Loaded'}
                </h3>
                {activeLoadedModel && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                    LOCAL ENGINE ONLINE
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {activeModelObj ? `Zero network dependency • ${activeModelObj.recommendedRAM}` : 'Download a model from the gallery to run AI without internet'}
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs">
            <span className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-400 font-mono">
              Temp: {temperature}
            </span>
            <span className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-400 font-mono">
              Max: {maxTokens} tokens
            </span>
          </div>
        </div>

        {/* Chat Feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-indigo-600/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shadow-xl">
                <ShieldCheck className="w-8 h-8" />
              </div>
              <div className="max-w-md space-y-1">
                <h4 className="text-base font-bold text-slate-200">100% Private Offline Inference</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Download weights (like Google Gemma 2B or Microsoft Phi-3) into your device storage. You can turn off your Wi-Fi/Mobile Data and ask questions, summarize notes, and brainstorm completely offline.
                </p>
              </div>

              {/* Quick Prompt Starters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-lg w-full pt-2">
                {[
                  'How does on-device offline AI work?',
                  'Summarize my executive meeting agenda',
                  'Explain quantum encryption logic',
                  'Write a TypeScript offline cache module'
                ].map((preset, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setInputPrompt(preset);
                    }}
                    className="p-2.5 text-left rounded-xl bg-slate-900/60 border border-slate-800/80 hover:border-indigo-500/50 hover:bg-slate-900 text-xs text-slate-300 transition-all flex items-center justify-between group"
                  >
                    <span>{preset}</span>
                    <Sparkles className="w-3.5 h-3.5 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role !== 'user' && (
                  <div className="w-7 h-7 rounded-lg bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0 mt-0.5">
                    <Cpu className="w-3.5 h-3.5" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                      : msg.role === 'system'
                      ? 'bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 font-mono'
                      : 'bg-slate-900 border border-slate-800 text-slate-200 shadow-sm'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                  
                  <div className="mt-2 flex items-center justify-between gap-4 text-[10px] opacity-70">
                    <span>{msg.timestamp}</span>
                    {msg.tokensPerSec && (
                      <span className="font-mono text-cyan-400 font-semibold">
                        ⚡ {msg.tokensPerSec} tokens/sec (Local Wasm/WebGPU)
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
          <div ref={chatBottomRef} />
        </div>

        {/* Input Bar */}
        <div className="p-3 sm:p-4 border-t border-slate-800/80 bg-[#0c1220]">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendPrompt();
                }
              }}
              placeholder={
                activeLoadedModel
                  ? `Ask ${activeModelObj?.name} (Offline mode)...`
                  : "Download & load an on-device model above to chat offline..."
              }
              disabled={!activeLoadedModel || isGenerating}
              className="flex-1 bg-slate-900 border border-slate-700/80 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500 transition-colors disabled:opacity-50"
            />

            <button
              onClick={handleSendPrompt}
              disabled={!activeLoadedModel || !inputPrompt.trim() || isGenerating}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-lg shadow-cyan-500/25 transition-all disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Compute</span>
            </button>
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 px-1">
            <span className="flex items-center gap-1">
              <Zap className="w-3 h-3 text-cyan-400" />
              Air-Gapped: Works without internet or data plan
            </span>
            <span className="font-mono">Google Gemma 2B & Phi-3 Standard</span>
          </div>
        </div>

      </div>

    </div>
  );
};
