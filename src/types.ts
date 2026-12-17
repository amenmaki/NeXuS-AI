export type VerificationStatus = 'VERIFIED' | 'PENDING' | 'UNVERIFIED';

export type TaskPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  role: string;
  avatarUrl: string;
  verificationStatus: VerificationStatus;
  verificationCode: string;
  is2FAEnabled: boolean;
  authToken: string;
  createdAt: number;
  lastCloudSync: number;
}

export interface Participant {
  id: string;
  name: string;
  role: string;
  isSpeaking: boolean;
  isMuted: boolean;
  isVideoOn: boolean;
  avatarColor: string;
}

export interface CaptionEntry {
  id: string;
  speakerName: string;
  text: string;
  timestamp: string;
  confidenceScore: number;
  isHighlighted: boolean;
}

export interface ActionItem {
  id: string;
  title: string;
  assignee: string;
  dueDate: string;
  isCompleted: boolean;
  priority: TaskPriority;
}

export interface MeetingSummary {
  id: string;
  meetingTitle: string;
  duration: string;
  date: string;
  executiveOverview: string;
  keyDecisions: string[];
  actionItems: ActionItem[];
  sentimentScore: number; // 0.0 - 1.0
  llmModelUsed: string;
  audioDurationSecs: number;
  createdAt: number;
}

export interface ExecutiveTask {
  id: string;
  title: string;
  project: string;
  priority: TaskPriority;
  dueDate: string;
  isCompleted: boolean;
  category: 'AI Pipeline' | 'Executive' | 'Architecture' | 'Review' | 'Security';
}

export interface ScheduleEvent {
  id: string;
  title: string;
  date: string;
  timeRange: string;
  locationOrUrl: string;
  participants: string[];
  hasConflict: boolean;
  conflictReason?: string;
  category: 'Meeting' | 'Review' | 'Keynote' | 'Strategy' | 'Focus Time';
}

export interface ContextMemory {
  id: string;
  category: 'Project Rule' | 'Strategic Decision' | 'Preference' | 'Security Policy' | 'Team Contact';
  key: string;
  content: string;
  importance: 'HIGH' | 'MEDIUM' | 'CRITICAL';
  updatedAt: string;
}

export interface VoiceLogEntry {
  id: string;
  query: string;
  response: string;
  timestamp: string;
  status: 'SUCCESS' | 'EXECUTED' | 'QUERY';
  intent: string;
}

export interface AnalyticsData {
  weeklyHoursSaved: number;
  meetingsTranscribed: number;
  decisionsLogged: number;
  modelInferenceLatencyMs: number;
  syncSuccessRatePercent: number;
  activeContextTokens: number;
}
