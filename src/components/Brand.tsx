/** The Ankahi mark: two threads woven over and under, like khadi cloth. */
export function BrandMark({ className = "brand-mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="10" fill="#f4efe4" />
      {/* warp: indigo (the nurse's voice) */}
      <path d="M13 7v26" stroke="#1f2a5c" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M27 7v26" stroke="#1f2a5c" strokeWidth="4.5" strokeLinecap="round" />
      {/* weft: turmeric (the patient's voice), passing over and under */}
      <path d="M7 15h4M15 15h10M29 15h4" stroke="#d99a1b" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M7 25h20M31 25h2" stroke="#d99a1b" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  );
}
