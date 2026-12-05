import { STORE_INFO } from "../lib/site-info";

export function InstagramIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

export function YoutubeIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="5" width="20" height="14" rx="4" />
      <path d="M10 9.5v5l4.5-2.5z" fill="currentColor" />
    </svg>
  );
}

export default function SnsLinks({ className = "sns-links" }: { className?: string }) {
  return (
    <span className={className}>
      <a href={STORE_INFO.sns.instagram} target="_blank" rel="noopener noreferrer" aria-label="월드킹 김포점 인스타그램" title="Instagram">
        <InstagramIcon />
      </a>
      <a href={STORE_INFO.sns.youtube} target="_blank" rel="noopener noreferrer" aria-label="월드킹 김포점 유튜브" title="YouTube">
        <YoutubeIcon />
      </a>
    </span>
  );
}
