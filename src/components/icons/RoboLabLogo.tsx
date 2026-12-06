import React, { useId } from 'react';

interface RoboLabMarkProps {
  className?: string;
  /** Wrap inside the luxury squircle app-icon badge */
  badge?: boolean;
  /** Harmonize badge surface for light or dark UI themes */
  theme?: 'light' | 'dark';
  title?: string;
}

/**
 * Official RoboLab Studio "Spark-R" Monogram (Opsi A)
 * Infinite-resolution inline SVG harmonized for both light and dark surfaces.
 */
export const RoboLabMark: React.FC<RoboLabMarkProps> = ({
  className = 'w-8 h-8',
  badge = false,
  theme = 'light',
  title = 'RoboLab Studio',
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `rl-bg-${uid}`;
  const rimId = `rl-rim-${uid}`;
  const blueId = `rl-blue-${uid}`;
  const goldId = `rl-gold-${uid}`;
  const isLight = theme === 'light';

  if (badge) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 256 256"
        fill="none"
        className={className}
        role="img"
        aria-label={title}
      >
        <defs>
          {isLight ? (
            <>
              <linearGradient id={bgId} x1="16" y1="16" x2="240" y2="240" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#EAF2FF" />
              </linearGradient>
              <linearGradient id={rimId} x1="16" y1="16" x2="240" y2="240" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#BFDBFE" />
                <stop offset="55%" stopColor="#CBD5E1" />
                <stop offset="100%" stopColor="#FCD34D" />
              </linearGradient>
              <linearGradient id={blueId} x1="60" y1="42" x2="196" y2="212" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#2563EB" />
                <stop offset="52%" stopColor="#124AB8" />
                <stop offset="100%" stopColor="#0A2E75" />
              </linearGradient>
              <linearGradient id={goldId} x1="120" y1="74" x2="214" y2="214" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FBBF24" />
                <stop offset="50%" stopColor="#EB9E0B" />
                <stop offset="100%" stopColor="#C97304" />
              </linearGradient>
            </>
          ) : (
            <>
              <linearGradient id={bgId} x1="16" y1="16" x2="240" y2="240" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#11264F" />
                <stop offset="100%" stopColor="#071124" />
              </linearGradient>
              <linearGradient id={rimId} x1="16" y1="16" x2="240" y2="240" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#3B8BFF" stopOpacity="0.48" />
                <stop offset="55%" stopColor="#1E3A6D" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#F5B21B" stopOpacity="0.48" />
              </linearGradient>
              <linearGradient id={blueId} x1="60" y1="42" x2="196" y2="212" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#3B8BFF" />
                <stop offset="52%" stopColor="#155AD0" />
                <stop offset="100%" stopColor="#093482" />
              </linearGradient>
              <linearGradient id={goldId} x1="120" y1="74" x2="214" y2="214" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFE680" />
                <stop offset="50%" stopColor="#F5B21B" />
                <stop offset="100%" stopColor="#D47E06" />
              </linearGradient>
            </>
          )}
        </defs>
        <rect
          x="12"
          y="12"
          width="232"
          height="232"
          rx="56"
          fill={`url(#${bgId})`}
          stroke={`url(#${rimId})`}
          strokeWidth={isLight ? '5' : '4'}
        />
        <g transform="translate(8, 6) scale(0.94)">
          <path
            fill={`url(#${blueId})`}
            fillRule="evenodd"
            clipRule="evenodd"
            d="M64 68 L88 44 L148 44 C190 44 218 70 218 106 C218 142 190 166 148 166 L100 166 L100 210 C100 218 94 224 86 224 L78 224 C70 224 64 218 64 210 Z M100 78 L146 78 C166 78 180 89 180 106 C180 123 166 133 146 133 L100 133 Z"
          />
          <circle cx="144" cy="106" r="14" fill={`url(#${goldId})`} />
          <path
            fill={`url(#${goldId})`}
            d="M140 176 L182 176 L226 216 C230 220 227 224 221 224 L184 224 L138 182 C135 179 137 176 140 176 Z"
          />
          <rect x="64" y="230" width="36" height="6" rx="3" fill={`url(#${goldId})`} opacity="0.92" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      fill="none"
      className={className}
      role="img"
      aria-label={title}
    >
      <defs>
        <linearGradient id={blueId} x1="48" y1="30" x2="204" y2="220" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isLight ? '#2563EB' : '#3B8BFF'} />
          <stop offset="52%" stopColor={isLight ? '#124AB8' : '#155AD0'} />
          <stop offset="100%" stopColor={isLight ? '#0A2E75' : '#093482'} />
        </linearGradient>
        <linearGradient id={goldId} x1="116" y1="68" x2="224" y2="224" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isLight ? '#FBBF24' : '#FFE680'} />
          <stop offset="50%" stopColor={isLight ? '#EB9E0B' : '#F5B21B'} />
          <stop offset="100%" stopColor={isLight ? '#C97304' : '#D47E06'} />
        </linearGradient>
      </defs>
      <g transform="translate(-8, -4) scale(1.03)">
        <path
          fill={`url(#${blueId})`}
          fillRule="evenodd"
          clipRule="evenodd"
          d="M54 62 L78 38 L142 38 C186 38 214 64 214 102 C214 140 186 164 142 164 L92 164 L92 212 C92 220 86 226 78 226 L68 226 C60 226 54 220 54 212 Z M92 73 L140 73 C161 73 175 84 175 102 C175 120 161 130 140 130 L92 130 Z"
        />
        <circle cx="138" cy="102" r="14.5" fill={`url(#${goldId})`} />
        <path
          fill={`url(#${goldId})`}
          d="M134 175 L178 175 L224 218 C228 222 225 226 219 226 L180 226 L132 181 C129 178 131 175 134 175 Z"
        />
        <rect x="54" y="233" width="38" height="6.5" rx="3.25" fill={`url(#${goldId})`} opacity="0.92" />
      </g>
    </svg>
  );
};

interface RoboLabStackedLogoProps {
  className?: string;
  theme?: 'light' | 'dark';
}

/**
 * Full Stacked RoboLab Studio Lockup (Spark-R + ROBOLAB / ─── STUDIO ───)
 */
export const RoboLabStackedLogo: React.FC<RoboLabStackedLogoProps> = ({
  className = 'w-44 h-auto',
  theme = 'dark',
}) => {
  const uid = useId().replace(/:/g, '');
  const blueId = `rls-blue-${uid}`;
  const goldId = `rls-gold-${uid}`;
  const isLight = theme === 'light';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 400 330"
      fill="none"
      className={className}
      role="img"
      aria-label="RoboLab Studio"
    >
      <defs>
        <linearGradient id={blueId} x1="126" y1="36" x2="270" y2="206" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isLight ? '#2563EB' : '#3B8BFF'} />
          <stop offset="52%" stopColor={isLight ? '#124AB8' : '#155AD0'} />
          <stop offset="100%" stopColor={isLight ? '#0A2E75' : '#093482'} />
        </linearGradient>
        <linearGradient id={goldId} x1="176" y1="74" x2="282" y2="208" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isLight ? '#FBBF24' : '#FFE680'} />
          <stop offset="50%" stopColor={isLight ? '#EB9E0B' : '#F5B21B'} />
          <stop offset="100%" stopColor={isLight ? '#C97304' : '#D47E06'} />
        </linearGradient>
      </defs>
      <g transform="translate(72, 10) scale(0.86)">
        <path
          fill={`url(#${blueId})`}
          fillRule="evenodd"
          clipRule="evenodd"
          d="M72 60 L96 36 L156 36 C198 36 226 62 226 98 C226 134 198 158 156 158 L108 158 L108 206 C108 214 102 220 94 220 L86 220 C78 220 72 214 72 206 Z M108 70 L154 70 C174 70 188 81 188 98 C188 115 174 125 154 125 L108 125 Z"
        />
        <circle cx="152" cy="98" r="14" fill={`url(#${goldId})`} />
        <path
          fill={`url(#${goldId})`}
          d="M148 168 L190 168 L236 212 C240 216 237 220 231 220 L194 220 L146 174 C143 171 145 168 148 168 Z"
        />
        <rect x="72" y="226" width="36" height="6" rx="3" fill={`url(#${goldId})`} opacity="0.92" />
      </g>
      <text
        x="200"
        y="264"
        textAnchor="middle"
        fontFamily="'Outfit', 'Inter', 'Segoe UI', -apple-system, sans-serif"
        fontSize="38"
        fontWeight="800"
        letterSpacing="2.8"
        fill={isLight ? '#0B2E70' : '#F8FAFC'}
      >
        ROBOLAB
      </text>
      <line x1="90" y1="290" x2="132" y2="290" stroke={`url(#${goldId})`} strokeWidth="2" strokeLinecap="round" />
      <text
        x="200"
        y="296"
        textAnchor="middle"
        fontFamily="'Outfit', 'Inter', 'Segoe UI', -apple-system, sans-serif"
        fontSize="15"
        fontWeight="700"
        letterSpacing="7.5"
        fill={isLight ? '#D98B0A' : '#F7C23B'}
      >
        STUDIO
      </text>
      <line x1="268" y1="290" x2="310" y2="290" stroke={`url(#${goldId})`} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
};
