import React, { useState, useEffect } from 'react';
import {
  X,
  Key,
  Copy,
  Check,
  Plus,
  Trash2,
  Loader2,
  Code2,
  Play,
  Globe,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  query,
  where,
  onSnapshot,
  setDoc,
  updateDoc,
  serverTimestamp
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';

export interface NexusApiKeyRecord {
  id: string;
  label: string;
  maskedKey: string;
  status: 'active' | 'revoked';
  createdAtMs: number;
}

interface NexusApiModalProps {
  isOpen: boolean;
  onClose: () => void;
  firebaseUser: FirebaseUser | null;
}

export const NexusApiModal: React.FC<NexusApiModalProps> = ({
  isOpen,
  onClose,
  firebaseUser,
}) => {
  const [label, setLabel] = useState('My Website Bot');
  const [creating, setCreating] = useState(false);
  const [newlyIssuedKey, setNewlyIssuedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState<string | null>(null);
  const [snippetTab, setSnippetTab] = useState<'js' | 'curl' | 'python'>('js');
  const [keys, setKeys] = useState<NexusApiKeyRecord[]>(() => {
    try {
      const saved = localStorage.getItem('nexus_dev_api_keys_local');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [apiError, setApiError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const uid = firebaseUser?.uid || null;
  const isVerifiedCloud = Boolean(firebaseUser && firebaseUser.emailVerified);
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://your-nexus-app.run.app';
  const endpointUrl = `${baseUrl}/api/v1/chat`;

  useEffect(() => {
    if (!isVerifiedCloud || !uid) return;
    const keysPath = `users/${uid}/apiKeys`;
    const q = query(collection(db, 'users', uid, 'apiKeys'), where('userId', '==', uid));
    const unsub = onSnapshot(
      q,
      snap => {
        const list: NexusApiKeyRecord[] = snap.docs.map(d => {
          const data = d.data();
          return {
            id: d.id,
            label: String(data.label || 'App Key'),
            maskedKey: String(data.maskedKey || 'nx_v1_••••'),
            status: data.status === 'revoked' ? 'revoked' : 'active',
            createdAtMs: data.createdAt?.toMillis?.() || Date.now(),
          };
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setKeys(list);
      },
      err => {
        handleFirestoreError(err, OperationType.LIST, keysPath);
      }
    );
    return () => unsub();
  }, [isVerifiedCloud, uid]);

  useEffect(() => {
    if (!isVerifiedCloud) {
      localStorage.setItem('nexus_dev_api_keys_local', JSON.stringify(keys));
    }
  }, [keys, isVerifiedCloud]);

  if (!isOpen) return null;

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);
    setTestResult(null);
    setCreating(true);
    try {
      const idToken = firebaseUser ? await firebaseUser.getIdToken() : '';
      const res = await fetch('/api/keys/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({ label: label.trim() || 'My External App' }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not issue NeXuS API key');
      }

      setNewlyIssuedKey(data.apiKey);

      if (isVerifiedCloud && uid) {
        const keyRef = doc(db, 'users', uid, 'apiKeys', data.keyId);
        await setDoc(keyRef, {
          id: data.keyId,
          userId: uid,
          label: data.label,
          maskedKey: data.maskedKey,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        setKeys(prev => [
          {
            id: data.keyId,
            label: data.label,
            maskedKey: data.maskedKey,
            status: 'active',
            createdAtMs: Date.now(),
          },
          ...prev,
        ]);
      }
    } catch (err: any) {
      setApiError(err?.message || 'Failed to generate API key.');
    } finally {
      setCreating(false);
    }
  };

  const handleRevokeKey = async (keyId: string) => {
    setApiError(null);
    try {
      const idToken = firebaseUser ? await firebaseUser.getIdToken() : '';
      await fetch('/api/keys/revoke', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({ keyId }),
      });

      if (isVerifiedCloud && uid) {
        await updateDoc(doc(db, 'users', uid, 'apiKeys', keyId), {
          status: 'revoked',
          updatedAt: serverTimestamp(),
        });
      } else {
        setKeys(prev => prev.map(k => (k.id === keyId ? { ...k, status: 'revoked' } : k)));
      }
    } catch (err: any) {
      setApiError(err?.message || 'Failed to revoke API key.');
    }
  };

  const handleTestLiveApi = async () => {
    if (!newlyIssuedKey) return;
    setTesting(true);
    setTestResult(null);
    setApiError(null);
    try {
      const res = await fetch('/api/v1/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${newlyIssuedKey}`,
        },
        body: JSON.stringify({
          message: 'Say hello in one short sentence and confirm who built you.',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setTestResult(JSON.stringify(data, null, 2));
    } catch (err: any) {
      setApiError(err?.message || 'Live API test failed');
    } finally {
      setTesting(false);
    }
  };

  const sampleToken = newlyIssuedKey || 'YOUR_NEXUS_API_KEY';
  const jsSnippet = `const res = await fetch("${endpointUrl}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": "Bearer ${sampleToken}"
  },
  body: JSON.stringify({
    message: "Hello NeXuS! Who built you?",
    webSearch: false
  })
});
const data = await res.json();
console.log(data.text);`;

  const curlSnippet = `curl -X POST "${endpointUrl}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${sampleToken}" \\
  -d '{"message":"Hello NeXuS!","webSearch":false}'`;

  const pythonSnippet = `import requests

resp = requests.post(
    "${endpointUrl}",
    headers={"Authorization": "Bearer ${sampleToken}"},
    json={"message": "Hello NeXuS!", "webSearch": False}
)
print(resp.json()["text"])`;

  const activeSnippet = snippetTab === 'js' ? jsSnippet : snippetTab === 'curl' ? curlSnippet : pythonSnippet;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#0d1426] border border-cyan-500/40 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0a1020] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300">
              <Code2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Get NeXuS API — Connect Any Website</h3>
              <p className="text-[11px] text-slate-400">
                Create a Bearer API key to power external websites, bots, and apps with NeXuS Omni AI
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Endpoint Banner */}
          <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1.5">
                <Globe className="w-3 h-3 text-cyan-400" />
                REST Endpoint (POST)
              </div>
              <div className="font-mono text-xs text-cyan-300 truncate mt-0.5">{endpointUrl}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(endpointUrl).catch(() => {});
                setCopiedSnippet('url');
                setTimeout(() => setCopiedSnippet(null), 1500);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold shrink-0 flex items-center gap-1 cursor-pointer"
            >
              {copiedSnippet === 'url' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSnippet === 'url' ? 'Copied' : 'Copy URL'}</span>
            </button>
          </div>

          {/* Auth Notice when signed out */}
          {!firebaseUser && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
              <span>Please sign in to your NeXuS account first to generate and manage personal API keys.</span>
            </div>
          )}

          {/* Create API Key Form */}
          <form onSubmit={handleGenerateKey} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={label}
              onChange={e => setLabel(e.target.value)}
              maxLength={60}
              disabled={!firebaseUser}
              placeholder="App or website name (e.g. Portfolio Bot)"
              className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={creating || !firebaseUser}
              className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-cyan-600/20 disabled:opacity-50 cursor-pointer shrink-0"
            >
              {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Generate NeXuS API Key</span>
            </button>
          </form>

          {apiError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{apiError}</span>
            </div>
          )}

          {/* Newly Issued Key Box */}
          {newlyIssuedKey && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/40 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  Your New NeXuS API Key (Copy & Save Now)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleTestLiveApi}
                    disabled={testing}
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {testing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                    <span>Test Live</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(newlyIssuedKey).catch(() => {});
                      setCopiedKey(true);
                      setTimeout(() => setCopiedKey(false), 1800);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey ? 'Copied!' : 'Copy Key'}</span>
                  </button>
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[11px] text-emerald-200 break-all select-all">
                {newlyIssuedKey}
              </div>
              {testResult && (
                <pre className="p-2.5 rounded-lg bg-slate-950 border border-indigo-500/30 font-mono text-[11px] text-cyan-200 overflow-x-auto">
                  {testResult}
                </pre>
              )}
            </div>
          )}

          {/* Code Integration Snippets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex gap-1.5">
                {(['js', 'curl', 'python'] as const).map(tab => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSnippetTab(tab)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase cursor-pointer transition-colors ${
                      snippetTab === tab
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                    }`}
                  >
                    {tab === 'js' ? 'JavaScript' : tab}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(activeSnippet).catch(() => {});
                  setCopiedSnippet('code');
                  setTimeout(() => setCopiedSnippet(null), 1500);
                }}
                className="text-[11px] text-cyan-300 hover:text-cyan-200 flex items-center gap-1 cursor-pointer"
              >
                {copiedSnippet === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSnippet === 'code' ? 'Copied' : 'Copy Code'}</span>
              </button>
            </div>
            <pre className="p-3.5 rounded-xl bg-[#070b14] border border-slate-800 font-mono text-[11px] text-slate-200 overflow-x-auto leading-relaxed">
              <code>{activeSnippet}</code>
            </pre>
          </div>

          {/* Issued Keys Registry */}
          {keys.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Issued API Keys ({keys.length})
              </h4>
              <div className="space-y-1.5">
                {keys.map(k => (
                  <div
                    key={k.id}
                    className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Key className={`w-3.5 h-3.5 shrink-0 ${k.status === 'active' ? 'text-cyan-400' : 'text-slate-600'}`} />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-200 truncate">{k.label}</div>
                        <div className="font-mono text-[10px] text-slate-400">{k.maskedKey}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          k.status === 'active'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {k.status}
                      </span>
                      {k.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => handleRevokeKey(k.id)}
                          title="Revoke key"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
