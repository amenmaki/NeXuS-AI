import {
  UserAccount,
  MeetingSummary,
  CaptionEntry,
  ExecutiveTask,
  ScheduleEvent,
  ContextMemory,
  VoiceLogEntry,
  AnalyticsData
} from './types';

export const INITIAL_USER: UserAccount = {
  id: 'usr-nexus-01',
  email: 'amenmaki13@gmail.com',
  name: 'Amen Maki',
  role: 'Principal AI Architect',
  avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  verificationStatus: 'VERIFIED',
  verificationCode: '849201',
  is2FAEnabled: true,
  authToken: 'nexus_sec_tok_99182a7f82c',
  createdAt: Date.now() - 86400000 * 14,
  lastCloudSync: Date.now() - 120000
};

export const INITIAL_ANALYTICS: AnalyticsData = {
  weeklyHoursSaved: 14.8,
  meetingsTranscribed: 38,
  decisionsLogged: 124,
  modelInferenceLatencyMs: 142,
  syncSuccessRatePercent: 99.98,
  activeContextTokens: 819200
};

export const INITIAL_CAPTIONS: CaptionEntry[] = [
  {
    id: 'cap-1',
    speakerName: 'Sarah Chen (Lead AI Architect)',
    text: 'For the NeXuS 5.3 release, our latency benchmark dropped down to 142ms using the speculative decoding pipeline.',
    timestamp: '10:04:12 AM',
    confidenceScore: 0.99,
    isHighlighted: false
  },
  {
    id: 'cap-2',
    speakerName: 'Alex Rivera (VP Engineering)',
    text: 'That is outstanding. Amen, what is the status of the real-time cloud and offline synchronization fallback?',
    timestamp: '10:04:35 AM',
    confidenceScore: 0.98,
    isHighlighted: true
  },
  {
    id: 'cap-3',
    speakerName: 'Amen Maki (You)',
    text: 'The offline database cache operates with zero data loss. When connectivity restores, delta compression syncs seamlessly with Firestore.',
    timestamp: '10:04:58 AM',
    confidenceScore: 0.99,
    isHighlighted: false
  },
  {
    id: 'cap-4',
    speakerName: 'NeXuS 5.3 Pro (Copilot)',
    text: 'Decision logged: Confirmed dual-state caching engine active with optimistic conflict resolution.',
    timestamp: '10:05:15 AM',
    confidenceScore: 1.0,
    isHighlighted: true
  }
];

export const INITIAL_SUMMARIES: MeetingSummary[] = [
  {
    id: 'sum-1',
    meetingTitle: 'NeXuS 5.3 Architecture Review & Cloud Sync Protocol',
    duration: '42 mins',
    date: 'Today, 10:00 AM',
    executiveOverview: 'Reviewed end-to-end edge inference pipelines and offline-first delta synchronizer. Approved deployment of dual-tier memory indexing across executive workspaces.',
    keyDecisions: [
      'Adopted speculative streaming for sub-150ms voice assistant responses.',
      'Enforced biometric + 2FA security verification across executive portal accounts.',
      'Approved offline queue replay with atomic commit timestamps.'
    ],
    actionItems: [
      {
        id: 'act-1',
        title: 'Review Cloud Run reverse proxy SSL termination rules',
        assignee: 'Amen Maki',
        dueDate: 'Today, 5:00 PM',
        isCompleted: false,
        priority: 'CRITICAL'
      },
      {
        id: 'act-2',
        title: 'Deploy NeXuS 5.3 Pro speculative weights to inference cluster',
        assignee: 'Sarah Chen',
        dueDate: 'Tomorrow, 12:00 PM',
        isCompleted: true,
        priority: 'HIGH'
      }
    ],
    sentimentScore: 0.94,
    llmModelUsed: 'NeXuS 5.3 Pro LLM',
    audioDurationSecs: 2520,
    createdAt: Date.now() - 3600000
  },
  {
    id: 'sum-2',
    meetingTitle: 'Executive Strategic Planning & Voice AI Integration',
    duration: '28 mins',
    date: 'Yesterday, 3:30 PM',
    executiveOverview: 'Synthesized voice engine telemetry. Evaluated natural language intent recognition across live meeting transcripts and calendar event scheduling.',
    keyDecisions: [
      'Standardized meeting summary templates with actionable bullet points and confidence grading.',
      'Integrated real-time audio wave visualizer directly into the voice HUD.'
    ],
    actionItems: [
      {
        id: 'act-3',
        title: 'Calibrate noise suppression model for low-bandwidth audio feeds',
        assignee: 'Alex Rivera',
        dueDate: 'Aug 18',
        isCompleted: false,
        priority: 'MEDIUM'
      }
    ],
    sentimentScore: 0.88,
    llmModelUsed: 'NeXuS 5.3 Pro LLM',
    audioDurationSecs: 1680,
    createdAt: Date.now() - 86400000
  }
];

export const INITIAL_TASKS: ExecutiveTask[] = [
  {
    id: 'tsk-1',
    title: 'Finalize offline sync queue unit tests with mock network dropouts',
    project: 'Core Engine',
    priority: 'CRITICAL',
    dueDate: 'Today',
    isCompleted: false,
    category: 'Architecture'
  },
  {
    id: 'tsk-2',
    title: 'Audit JWT session rotation and 2FA token security policy',
    project: 'Auth & Security',
    priority: 'HIGH',
    dueDate: 'Tomorrow',
    isCompleted: false,
    category: 'Security'
  },
  {
    id: 'tsk-3',
    title: 'Benchmark NeXuS 5.3 context memory retrieval latency over 1M tokens',
    project: 'Inference',
    priority: 'HIGH',
    dueDate: 'Aug 18',
    isCompleted: true,
    category: 'AI Pipeline'
  },
  {
    id: 'tsk-4',
    title: 'Publish executive briefing report on AI-assisted decision making',
    project: 'Executive Suite',
    priority: 'MEDIUM',
    dueDate: 'Aug 20',
    isCompleted: false,
    category: 'Executive'
  }
];

export const INITIAL_EVENTS: ScheduleEvent[] = [
  {
    id: 'evt-1',
    title: 'AI Architecture Core Sync',
    date: 'Today',
    timeRange: '10:00 AM – 10:45 AM',
    locationOrUrl: 'Meet: meet.google.com/nexus-arch',
    participants: ['Amen Maki', 'Sarah Chen', 'Alex Rivera'],
    hasConflict: false,
    category: 'Meeting'
  },
  {
    id: 'evt-2',
    title: 'Q3 Executive AI Roadmap Review',
    date: 'Today',
    timeRange: '02:00 PM – 03:00 PM',
    locationOrUrl: 'Executive Boardroom & Virtual',
    participants: ['Amen Maki', 'Board of Directors', 'VP Eng'],
    hasConflict: false,
    category: 'Strategy'
  },
  {
    id: 'evt-3',
    title: 'Live Voice Model Telemetry Evaluation',
    date: 'Tomorrow',
    timeRange: '11:00 AM – 11:30 AM',
    locationOrUrl: 'Voice Lab Room 4A',
    participants: ['Amen Maki', 'Audio AI Team'],
    hasConflict: false,
    category: 'Review'
  }
];

export const INITIAL_MEMORIES: ContextMemory[] = [
  {
    id: 'mem-1',
    category: 'Project Rule',
    key: 'Dual-State Persistence Policy',
    content: 'Always cache mutations in local indexed state first with delta revision tags before attempting cloud replication.',
    importance: 'CRITICAL',
    updatedAt: '2 hours ago'
  },
  {
    id: 'mem-2',
    category: 'Strategic Decision',
    key: 'Target Inference Latency',
    content: 'Sub-150ms first-token latency target maintained across all voice HUD queries using quantized weights.',
    importance: 'HIGH',
    updatedAt: 'Yesterday'
  },
  {
    id: 'mem-3',
    category: 'Security Policy',
    key: 'Zero-Trust Workspace Auth',
    content: 'Require active 2FA confirmation and periodic token rotation for executive-level dashboard access.',
    importance: 'CRITICAL',
    updatedAt: '3 days ago'
  }
];

export const INITIAL_VOICE_LOGS: VoiceLogEntry[] = [
  {
    id: 'vlog-1',
    query: 'Summarize key action items from the 10 AM Architecture meeting',
    response: 'Identified 2 action items: Review Cloud Run reverse proxy rules (Amen, Today) and Deploy speculative weights (Sarah, Tomorrow).',
    timestamp: '10:48 AM',
    status: 'EXECUTED',
    intent: 'Meeting Summarization'
  },
  {
    id: 'vlog-2',
    query: 'What is our current cloud synchronization status?',
    response: 'Cloud synchronization is active and healthy. 0 pending offline mutations; sync success rate is 99.98%.',
    timestamp: '09:15 AM',
    status: 'QUERY',
    intent: 'System Diagnostics'
  }
];
