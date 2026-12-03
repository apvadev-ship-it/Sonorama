import React from 'react';

interface CfaLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  showText?: boolean;
  className?: string;
  variant?: 'light' | 'dark' | 'auto';
  iconOnly?: boolean;
  onClick?: () => void;
}

/**
 * SonoramaIcon: The official vector SVG icon of SONORAMA
 * Featuring the signature 5-bar soundwave with the integrated tubular 'S'
 */
export const SonoramaIcon: React.FC<{ className?: string; size?: number | string; useGradient?: boolean }> = ({ 
  className = 'w-8 h-8', 
  size,
  useGradient = true
}) => {
  const gradientId = "sonoramaIconGradient";
  return (
    <svg 
      viewBox="0 0 100 100" 
      fill="none" 
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      style={size ? { width: size, height: size } : undefined}
      aria-label="SONORAMA Logo Icon"
    >
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6366f1" />
          <stop offset="50%" stopColor="#4f46e5" />
          <stop offset="100%" stopColor="#312e81" />
        </linearGradient>
      </defs>

      {/* 1. Outer Left Soundwave Pill (Short) */}
      <rect x="8" y="33" width="8" height="34" rx="4" fill={useGradient ? `url(#${gradientId})` : "currentColor"} />

      {/* 2. Inner Left Soundwave Pill (Medium-Tall) */}
      <rect x="24" y="18" width="8" height="64" rx="4" fill={useGradient ? `url(#${gradientId})` : "currentColor"} />

      {/* 3. Center 'S' Wave Element (Tallest, Signature Tubular Path) */}
      <path 
        d="M 44 38 L 44 19 C 44 8.5, 56 8.5, 56 19 L 56 44 C 56 53, 44 47, 44 56 L 44 81 C 44 91.5, 56 91.5, 56 81 L 56 62" 
        stroke={useGradient ? `url(#${gradientId})` : "currentColor"} 
        strokeWidth="8" 
        strokeLinecap="round" 
        strokeLinejoin="round" 
      />

      {/* 4. Inner Right Soundwave Pill (Medium-Tall) */}
      <rect x="68" y="18" width="8" height="64" rx="4" fill={useGradient ? `url(#${gradientId})` : "currentColor"} />

      {/* 5. Outer Right Soundwave Pill (Short) */}
      <rect x="84" y="33" width="8" height="34" rx="4" fill={useGradient ? `url(#${gradientId})` : "currentColor"} />
    </svg>
  );
};

/**
 * SonoramaVectorLogo: Complete horizontal vector SVG of the official SONORAMA brand
 */
export const SonoramaVectorLogo: React.FC<{ 
  className?: string;
  textColor?: string;
}> = ({ 
  className = 'h-10 w-auto',
  textColor = 'currentColor'
}) => {
  return (
    <svg 
      viewBox="0 0 450 100" 
      fill="none" 
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="SONORAMA - Cancionero Digital Cristiano"
    >
      {/* === ICON MARK (Left: 0..100) === */}
      <g color={textColor}>
        {/* Left Short */}
        <rect x="8" y="33" width="8" height="34" rx="4" fill="currentColor" />
        {/* Left Medium */}
        <rect x="24" y="18" width="8" height="64" rx="4" fill="currentColor" />
        {/* Center S */}
        <path 
          d="M 44 38 L 44 19 C 44 8.5, 56 8.5, 56 19 L 56 44 C 56 53, 44 47, 44 56 L 44 81 C 44 91.5, 56 91.5, 56 81 L 56 62" 
          stroke="currentColor" 
          strokeWidth="8" 
          strokeLinecap="round" 
          strokeLinejoin="round" 
        />
        {/* Right Medium */}
        <rect x="68" y="18" width="8" height="64" rx="4" fill="currentColor" />
        {/* Right Short */}
        <rect x="84" y="33" width="8" height="34" rx="4" fill="currentColor" />
      </g>

      {/* === BRAND TYPOGRAPHY: S O N O R Λ M Λ (x: 125..440, y: 15..62) === */}
      <g fill={textColor}>
        {/* S */}
        <path d="M 152 30.5 C 152 23.5, 145 19, 137.5 19 C 130 19, 125 23.5, 125 30 C 125 43, 152 38, 152 51 C 152 58.5, 145 63, 137 63 C 128.5 63, 124 57.5, 124 50 L 130.5 49.5 C 130.5 54.5, 133.5 57.5, 137.5 57.5 C 142 57.5, 145.5 54.5, 145.5 50.5 C 145.5 38.5, 118.5 43, 118.5 30 C 118.5 20.5, 126.5 13.5, 137.5 13.5 C 147.5 13.5, 158 19.5, 158 30.5 Z" />

        {/* O */}
        <path d="M 183.5 13.5 C 197.5 13.5, 208 24.5, 208 38 C 208 52, 197.5 63, 183.5 63 C 169.5 63, 159 52, 159 38 C 159 24.5, 169.5 13.5, 183.5 13.5 Z M 183.5 19.5 C 173.5 19.5, 165.5 27.5, 165.5 38 C 165.5 48.5, 173.5 57, 183.5 57 C 193.5 57, 201.5 48.5, 201.5 38 C 201.5 27.5, 193.5 19.5, 183.5 19.5 Z" />

        {/* N */}
        <path d="M 216 15 L 222.5 15 L 243.5 53.5 L 243.5 15 L 249.5 15 L 249.5 61.5 L 243 61.5 L 222 23 L 222 61.5 L 216 61.5 Z" />

        {/* O */}
        <path d="M 275.5 13.5 C 289.5 13.5, 300 24.5, 300 38 C 300 52, 289.5 63, 275.5 63 C 261.5 63, 251 52, 251 38 C 251 24.5, 261.5 13.5, 275.5 13.5 Z M 275.5 19.5 C 265.5 19.5, 257.5 27.5, 257.5 38 C 257.5 48.5, 265.5 57, 275.5 57 C 285.5 57, 293.5 48.5, 293.5 38 C 293.5 27.5, 285.5 19.5, 275.5 19.5 Z" />

        {/* R */}
        <path d="M 307.5 15 L 324.5 15 C 333 15, 339 20, 339 28.5 C 339 34.5, 335 39, 329 40.5 L 340 61.5 L 332.5 61.5 L 322.5 42 L 314 42 L 314 61.5 L 307.5 61.5 Z M 314 20.5 L 314 36.5 L 324 36.5 C 329 36.5, 332.5 33.5, 332.5 28.5 C 332.5 23.5, 329 20.5, 324 20.5 Z" />

        {/* Λ (Chevron A) */}
        <path d="M 358 14.5 L 369.5 61.5 L 362.5 61.5 L 358 42 L 353.5 61.5 L 346.5 61.5 Z" transform="translate(16, 0)" />
        {/* Adjusted Chevron A: Clean inverted V shape */}
        <path d="M 356 61.5 L 369.5 14.5 L 376.5 14.5 L 390 61.5 L 383 61.5 L 373 24.5 L 363 61.5 Z" />

        {/* M */}
        <path d="M 397 15 L 404.5 15 L 413.5 45.5 L 422.5 15 L 430 15 L 430 61.5 L 424 61.5 L 424 25.5 L 416 53.5 L 411 53.5 L 403 25.5 L 403 61.5 L 397 61.5 Z" />

        {/* Λ (Second Chevron A) */}
        <path d="M 436 61.5 L 449.5 14.5 L 456.5 14.5 L 470 61.5 L 463 61.5 L 453 24.5 L 443 61.5 Z" transform="translate(-10, 0)" />
      </g>

      {/* === SUBTITLE: CANCIONERO DIGITAL CRISTIANO (y: 82) === */}
      <text 
        x="126" 
        y="83" 
        fill={textColor} 
        fontFamily="system-ui, -apple-system, sans-serif" 
        fontSize="12" 
        fontWeight="600" 
        letterSpacing="0.32em"
        opacity="0.9"
      >
        CANCIONERO DIGITAL CRISTIANO
      </text>
    </svg>
  );
};

/**
 * Standard CfaLogo component (SONORAMA)
 * Supports all sizes, dark mode auto-switching, click handling, and custom variants.
 */
export const CfaLogo: React.FC<CfaLogoProps> = ({
  size = 'md',
  showText = true,
  className = '',
  iconOnly = false,
  onClick
}) => {
  const sizeConfig = {
    xs: {
      iconSize: 'w-5 h-5',
      title: 'text-sm',
      sub: 'text-[7.5px] tracking-[0.24em]',
      gap: 'gap-2'
    },
    sm: {
      iconSize: 'w-6 h-6',
      title: 'text-base sm:text-lg',
      sub: 'text-[8.5px] tracking-[0.26em]',
      gap: 'gap-2.5'
    },
    md: {
      iconSize: 'w-8 h-8 sm:w-9 sm:h-9',
      title: 'text-lg sm:text-xl',
      sub: 'text-[9.5px] sm:text-[10px] tracking-[0.28em]',
      gap: 'gap-3'
    },
    lg: {
      iconSize: 'w-10 h-10 sm:w-12 sm:h-12',
      title: 'text-2xl sm:text-3xl',
      sub: 'text-xs tracking-[0.3em]',
      gap: 'gap-3.5'
    },
    xl: {
      iconSize: 'w-14 h-14 sm:w-16 sm:h-16',
      title: 'text-3xl sm:text-4xl',
      sub: 'text-xs sm:text-sm tracking-[0.32em]',
      gap: 'gap-4'
    },
    '2xl': {
      iconSize: 'w-20 h-20 sm:w-24 sm:h-24',
      title: 'text-5xl sm:text-6xl',
      sub: 'text-base sm:text-lg tracking-[0.35em]',
      gap: 'gap-5'
    }
  };

  const current = sizeConfig[size];

  if (iconOnly) {
    return (
      <div 
        onClick={onClick}
        className={`inline-flex items-center justify-center text-slate-900 dark:text-white ${onClick ? 'cursor-pointer' : ''} ${className}`}
      >
        <SonoramaIcon className={current.iconSize} />
      </div>
    );
  }

  return (
    <div 
      onClick={onClick}
      className={`inline-flex items-center ${current.gap} select-none ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      {/* Official Vector Soundwave 'S' Icon */}
      <div className="text-slate-900 dark:text-white shrink-0">
        <SonoramaIcon className={current.iconSize} />
      </div>

      {/* Brand Typography */}
      {showText && (
        <div className="flex flex-col justify-center min-w-0">
          {/* Main Brand with Stylized Lambda A's (Λ) */}
          <div className={`font-black text-slate-900 dark:text-white leading-none tracking-wider flex items-baseline gap-[0.05em] font-sans ${current.title}`}>
            <span>SONOR</span>
            <span className="font-extrabold -mx-[0.02em]">Λ</span>
            <span>M</span>
            <span className="font-extrabold -mx-[0.02em]">Λ</span>
          </div>
          {/* Subtitle */}
          <span className={`font-bold text-slate-600 dark:text-slate-400 uppercase leading-none mt-1 whitespace-nowrap ${current.sub}`}>
            CANCIONERO DIGITAL CRISTIANO
          </span>
        </div>
      )}
    </div>
  );
};

export default CfaLogo;
