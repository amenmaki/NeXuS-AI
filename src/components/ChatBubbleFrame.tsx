import React from 'react';
import {
  SUGGESTED_BUBBLE_FRAMES,
  SuggestedBubbleFrame,
  CustomUploadedBubbleFrame,
} from '../data/nexusCustomization';

interface BubbleFrameEmblemProps {
  frameId: string;
  size?: 'sm' | 'md';
  imageDataUrl?: string;
}

export const BubbleFrameEmblem: React.FC<BubbleFrameEmblemProps> = ({ frameId, size = 'md', imageDataUrl }) => {
  const dim = size === 'sm' ? 'w-7 h-7' : 'w-9 h-9';

  if (imageDataUrl) {
    return (
      <img
        src={imageDataUrl}
        alt="Custom chat bubble emblem"
        className={`${dim} rounded-xl object-cover border-2 border-white/80 shadow-md shrink-0`}
      />
    );
  }

  switch (frameId) {
    case 'vox':
      return (
        <svg viewBox="0 0 40 40" className={`${dim} shrink-0 drop-shadow`} aria-hidden="true">
          <line x1="14" y1="9" x2="10" y2="2" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="26" y1="9" x2="30" y2="2" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="6" y="9" width="28" height="23" rx="5" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.5" />
          <rect x="9" y="12" width="22" height="17" rx="3" fill="#0284c7" />
          <path d="M13 18 L18 20 L13 22 Z" fill="#ecfeff" />
          <path d="M27 18 L22 20 L27 22 Z" fill="#ecfeff" />
          <path d="M13 25 Q20 28 27 25" stroke="#38bdf8" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'alastor':
      return (
        <svg viewBox="0 0 40 40" className={`${dim} shrink-0 drop-shadow`} aria-hidden="true">
          <path d="M12 12 L9 4 L16 10 Z" fill="#4c0519" stroke="#fb7185" strokeWidth="1.5" />
          <path d="M28 12 L31 4 L24 10 Z" fill="#4c0519" stroke="#fb7185" strokeWidth="1.5" />
          <circle cx="20" cy="22" r="12" fill="#e11d48" stroke="#fecdd3" strokeWidth="2" />
          <circle cx="25" cy="19" r="3.5" fill="none" stroke="#fde047" strokeWidth="1.8" />
          <circle cx="15" cy="19" r="2" fill="#fef08a" />
          <path d="M13 26 Q20 31 27 26" stroke="#fde047" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'niffty':
      return (
        <svg viewBox="0 0 40 40" className={`${dim} shrink-0 drop-shadow`} aria-hidden="true">
          <path d="M8 20 Q12 6 22 8 Q32 8 33 22 L28 32 L12 32 Z" fill="#f43f5e" stroke="#881337" strokeWidth="1.8" />
          <circle cx="20" cy="19" r="9" fill="#fff1f2" />
          <circle cx="20" cy="19" r="5" fill="#fbbf24" />
          <circle cx="20" cy="19" r="2.2" fill="#0f172a" />
          <path d="M16 27 Q20 30 24 27" stroke="#be123c" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'angel_dust':
      return (
        <svg viewBox="0 0 40 40" className={`${dim} shrink-0 drop-shadow`} aria-hidden="true">
          <ellipse cx="20" cy="21" rx="13" ry="11" fill="#ffffff" stroke="#f472b6" strokeWidth="2" />
          <path d="M9 17 Q6 8 15 12" fill="#fbcfe8" />
          <path d="M31 17 Q34 8 25 12" fill="#fbcfe8" />
          <circle cx="15" cy="19" r="2.3" fill="#ec4899" />
          <circle cx="25" cy="19" r="2.3" fill="#0f172a" />
          <circle cx="14" cy="25" r="2" fill="#f9a8d4" />
          <path d="M16 26 Q20 29 24 26" stroke="#db2777" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'vaggie':
      return (
        <svg viewBox="0 0 40 40" className={`${dim} shrink-0 drop-shadow`} aria-hidden="true">
          <path d="M8 10 L17 15 L12 20 Z" fill="#e11d48" />
          <path d="M32 10 L23 15 L28 20 Z" fill="#e11d48" />
          <circle cx="20" cy="22" r="11" fill="#e4e4e7" stroke="#18181b" strokeWidth="2" />
          <path d="M13 18 L18 22 M18 18 L13 22" stroke="#e11d48" strokeWidth="2" strokeLinecap="round" />
          <circle cx="25" cy="20" r="2.2" fill="#be123c" />
          <path d="M16 27 L24 26" stroke="#18181b" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'husk':
      return (
        <svg viewBox="0 0 40 40" className={`${dim} shrink-0 drop-shadow`} aria-hidden="true">
          <rect x="13" y="4" width="14" height="10" rx="2" fill="#18181b" stroke="#ef4444" strokeWidth="1.5" />
          <rect x="9" y="12" width="22" height="3" rx="1.5" fill="#18181b" />
          <circle cx="20" cy="24" r="10.5" fill="#52525b" stroke="#fecaca" strokeWidth="1.6" />
          <circle cx="16" cy="22" r="2" fill="#fbbf24" />
          <circle cx="24" cy="22" r="2" fill="#fbbf24" />
          <path d="M20 26 L18 29 L22 29 Z" fill="#ef4444" />
        </svg>
      );
    case 'lute':
      return (
        <svg viewBox="0 0 40 40" className={`${dim} shrink-0 drop-shadow`} aria-hidden="true">
          <ellipse cx="20" cy="7" rx="10" ry="2.5" fill="none" stroke="#eab308" strokeWidth="2" />
          <circle cx="20" cy="22" r="11.5" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2" />
          <path d="M12 19 Q16 15 18 21" stroke="#f8fafc" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M28 19 Q24 15 22 21" stroke="#f8fafc" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M15 27 L20 25 L25 27" stroke="#eab308" strokeWidth="2" fill="none" />
        </svg>
      );
    case 'adam':
      return (
        <svg viewBox="0 0 40 40" className={`${dim} shrink-0 drop-shadow`} aria-hidden="true">
          <ellipse cx="20" cy="6" rx="11" ry="2.6" fill="none" stroke="#facc15" strokeWidth="2.4" />
          <path d="M10 17 L7 8 L15 13 Z" fill="#facc15" />
          <path d="M30 17 L33 8 L25 13 Z" fill="#facc15" />
          <circle cx="20" cy="23" r="11" fill="#1e293b" stroke="#facc15" strokeWidth="2" />
          <path d="M13 20 L18 21 M27 20 L22 21" stroke="#fde047" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M14 27 Q20 31 26 27" stroke="#fde047" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'charlie':
      return (
        <svg viewBox="0 0 40 40" className={`${dim} shrink-0 drop-shadow`} aria-hidden="true">
          <circle cx="20" cy="21" r="12" fill="#fff1f2" stroke="#fb7185" strokeWidth="2" />
          <path d="M10 15 Q20 6 30 15" fill="#fef08a" />
          <circle cx="14" cy="24" r="2.5" fill="#fb7185" />
          <circle cx="26" cy="24" r="2.5" fill="#fb7185" />
          <circle cx="16" cy="19" r="1.8" fill="#0f172a" />
          <circle cx="24" cy="19" r="1.8" fill="#0f172a" />
          <path d="M16 25 Q20 29 24 25" stroke="#e11d48" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'lucifer':
      return (
        <svg viewBox="0 0 40 40" className={`${dim} shrink-0 drop-shadow`} aria-hidden="true">
          <rect x="13" y="4" width="14" height="10" rx="2" fill="#ffffff" stroke="#f87171" strokeWidth="1.6" />
          <circle cx="20" cy="9" r="3" fill="#dc2626" />
          <rect x="9" y="13" width="22" height="3" rx="1.5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
          <circle cx="20" cy="24" r="10" fill="#fff5f5" stroke="#fca5a5" strokeWidth="1.8" />
          <circle cx="15" cy="25" r="2.2" fill="#ef4444" />
          <circle cx="25" cy="25" r="2.2" fill="#ef4444" />
          <path d="M16 27 Q20 30 24 27" stroke="#991b1b" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'sir_pentious':
      return (
        <svg viewBox="0 0 40 40" className={`${dim} shrink-0 drop-shadow`} aria-hidden="true">
          <rect x="13" y="3" width="14" height="11" rx="2" fill="#312e81" stroke="#facc15" strokeWidth="1.8" />
          <circle cx="20" cy="9" r="2.6" fill="#ef4444" />
          <rect x="9" y="13" width="22" height="3" rx="1.5" fill="#1e1b4b" />
          <circle cx="20" cy="24" r="10.5" fill="#16a34a" stroke="#facc15" strokeWidth="2" />
          <circle cx="16" cy="22" r="2.2" fill="#fde047" />
          <circle cx="24" cy="22" r="2.2" fill="#fde047" />
          <path d="M16 27 Q20 30 24 27" stroke="#fef08a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'cherri_bomb':
      return (
        <svg viewBox="0 0 40 40" className={`${dim} shrink-0 drop-shadow`} aria-hidden="true">
          <path d="M10 15 Q16 5 28 11 L32 23 L12 24 Z" fill="#f472b6" stroke="#831843" strokeWidth="1.6" />
          <circle cx="20" cy="22" r="10.5" fill="#fff1f2" stroke="#ec4899" strokeWidth="2" />
          <circle cx="20" cy="20" r="4.5" fill="#ec4899" />
          <circle cx="20" cy="20" r="2" fill="#fef08a" />
          <circle cx="10" cy="30" r="4.5" fill="#18181b" stroke="#f43f5e" strokeWidth="1.5" />
          <path d="M10 25 L13 21" stroke="#facc15" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    default:
      return null;
  }
};

export function getSuggestedBubbleFrame(
  frameId?: string | null,
  customFrames: CustomUploadedBubbleFrame[] = []
): (SuggestedBubbleFrame & { imageDataUrl?: string }) | undefined {
  if (!frameId || frameId === 'none') return undefined;
  return (
    customFrames.find(f => f.id === frameId) ||
    SUGGESTED_BUBBLE_FRAMES.find(f => f.id === frameId)
  );
}
