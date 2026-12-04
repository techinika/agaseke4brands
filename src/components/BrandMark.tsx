import React, { useState } from "react";

import { getBrandInitials, getContrastTextColor, isSafeLogoUrl, normalizeHexColor } from "../lib/brandKit";

/**
 * Geometric Agaseke peace-basket inspired mark rendered crisply in #FF0000.
 */
export function AgasekeIcon({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="28" height="28" rx="6" fill="#FF0000" />
      <path
        d="M14 5L19.5 13H8.5L14 5Z"
        fill="#FFFFFF"
      />
      <path
        d="M7.5 15.2H20.5L18.4 22.2C18.1 23 17.4 23.5 16.5 23.5H11.5C10.6 23.5 9.9 23 9.6 22.2L7.5 15.2Z"
        fill="#FFFFFF"
      />
      <path
        d="M11.6 18.8L14 16.6L16.4 18.8L14 21L11.6 18.8Z"
        fill="#FF0000"
      />
    </svg>
  );
}

interface BrandLogoProps {
  logoUrl?: string;
  companyName: string;
  primaryColor?: string;
  size?: "sm" | "md" | "lg";
}

/**
 * White-labeled brand logo with automatic contrast-aware monogram fallback.
 */
export function BrandLogo({
  logoUrl,
  companyName,
  primaryColor,
  size = "md",
}: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  const sizeClass =
    size === "sm"
      ? "w-6 h-6 text-[10px] rounded"
      : size === "lg"
      ? "w-11 h-11 text-sm rounded-md"
      : "w-7 h-7 text-[11px] rounded-md";

  const bg = normalizeHexColor(primaryColor);
  const fg = getContrastTextColor(bg);
  const initials = getBrandInitials(companyName);

  if (logoUrl && isSafeLogoUrl(logoUrl) && !imgFailed) {
    return (
      <img
        src={logoUrl}
        alt={`${companyName} logo`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} object-cover shrink-0 border border-[#E5E5E5] bg-white`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} shrink-0 font-display font-bold flex items-center justify-center tracking-tight select-none`}
      style={{ backgroundColor: bg, color: fg }}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}

interface ResilientImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  aspectClassName?: string;
}

export function ResilientImage({
  src,
  alt,
  className = "w-full h-full object-cover",
  fallbackLabel,
  aspectClassName = "",
}: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[#F5F5F5] text-[#525252] border border-[#E5E5E5] ${aspectClassName} ${className}`}
        role="img"
        aria-label={alt}
      >
        <span className="font-display text-sm font-medium tracking-tight px-3 text-center">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function CreatorAvatar({
  name,
  initials,
  src,
  size = "md",
}: {
  name: string;
  initials: string;
  src?: string;
  size?: "sm" | "md" | "lg";
}) {
  const [failed, setFailed] = useState(false);
  const sizeClass =
    size === "sm"
      ? "w-8 h-8 text-xs"
      : size === "lg"
      ? "w-12 h-12 text-sm"
      : "w-9 h-9 text-xs";

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 bg-[#F5F5F5] border border-[#E5E5E5]`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full shrink-0 bg-[#0A0A0A] text-white font-display font-semibold flex items-center justify-center tracking-tight`}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}
