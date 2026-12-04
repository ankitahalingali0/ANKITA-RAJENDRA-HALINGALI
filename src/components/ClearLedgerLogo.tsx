import React from 'react';

interface ClearLedgerLogoProps {
  className?: string;
  inverted?: boolean;
}

export function ClearLedgerLogo({ className = 'w-7 h-7', inverted = false }: ClearLedgerLogoProps) {
  const shieldFill = inverted ? '#1E3A8A' : '#0F2744';
  const shieldStroke = inverted ? '#93C5FD' : '#1E3A8A';
  const walletFill = '#FFFFFF';
  const accentFill = inverted ? '#60A5FA' : '#2563EB';

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Protective Shield */}
      <path
        d="M18 2.5L5.5 7.5V16.8C5.5 24.55 10.83 31.68 18 33.5C25.17 31.68 30.5 24.55 30.5 16.8V7.5L18 2.5Z"
        fill={shieldFill}
        stroke={shieldStroke}
        strokeWidth="1.5"
      />
      {/* Inner Wallet Body */}
      <rect x="10.2" y="12.2" width="15.6" height="11.2" rx="2.2" fill={walletFill} />
      {/* Wallet Flap */}
      <path
        d="M10.2 14.2C10.2 13.0954 11.0954 12.2 12.2 12.2H23.8C24.9046 12.2 25.8 13.0954 25.8 14.2V15.5H10.2V14.2Z"
        fill={accentFill}
      />
      {/* Wallet Clasp */}
      <rect x="20.4" y="17.2" width="5.6" height="3.2" rx="1.2" fill={shieldFill} />
      <circle cx="22.1" cy="18.8" r="0.85" fill="#FFFFFF" />
    </svg>
  );
}
