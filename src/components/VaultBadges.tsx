export const SITE_LOGO_SRC = '/assets/aistudio/file_00000000625c920880bf805ce69556e1_6d336f07.png';
export const BOOST_BADGE_SRC = '/assets/aistudio/file_00000000c99c9208a7594624bb34b86f_c45aa5d4.png';
export const VERIFIED_BADGE_SRC = '/assets/aistudio/file_0000000020c89211b11aa9c7dd5442fe_d87211ab.png';
export const ADMIN_BADGE_SRC = '/assets/aistudio/file_00000000cccc92119326083391ac5f92_31acafb1.png';
export const VERIFIED_BUYER_BADGE_SRC = '/assets/aistudio/file_00000000b6b89208839bf37476d1b5e0_54a3652c.png';

interface BadgeIconProps {
  className?: string;
  alt?: string;
  blend?: boolean;
}

export function VaultLogo({
  className = 'w-12 h-12',
  alt = 'FFI ID VAULT',
  blend = true,
}: BadgeIconProps) {
  return (
    <span
      className={`relative inline-flex items-center justify-center overflow-hidden shrink-0 ${className}`}
      aria-label={alt}
    >
      <img
        src={SITE_LOGO_SRC}
        alt={alt}
        draggable={false}
        className={`w-full h-full object-cover scale-[3.5] origin-center pointer-events-none select-none ${
          blend ? 'mix-blend-screen' : ''
        }`}
      />
    </span>
  );
}

export function BoostBadgeIcon({
  className = 'w-6 h-6',
  alt = 'बूस्ट बैज',
  blend = true,
}: BadgeIconProps) {
  return (
    <span
      className={`relative inline-flex items-center justify-center overflow-hidden shrink-0 ${className}`}
      aria-label={alt}
    >
      <img
        src={BOOST_BADGE_SRC}
        alt={alt}
        draggable={false}
        className={`w-full h-full object-cover scale-[3.6] origin-center pointer-events-none select-none ${
          blend ? 'mix-blend-screen' : ''
        }`}
      />
    </span>
  );
}

export function VerifiedBadgeIcon({
  className = 'w-7 h-7',
  alt = 'वेरिफाइड सेलर बैज',
  blend = true,
}: BadgeIconProps) {
  return (
    <span
      className={`relative inline-flex items-center justify-center overflow-hidden shrink-0 ${className}`}
      aria-label={alt}
    >
      <img
        src={VERIFIED_BADGE_SRC}
        alt={alt}
        draggable={false}
        className={`w-full h-full object-cover scale-[3.25] origin-center pointer-events-none select-none ${
          blend ? 'mix-blend-screen' : ''
        }`}
      />
    </span>
  );
}

export function VerifiedBuyerBadgeIcon({
  className = 'w-7 h-7',
  alt = 'वेरिफाइड खरीदार बैज',
  blend = true,
}: BadgeIconProps) {
  return (
    <span
      className={`relative inline-flex items-center justify-center overflow-hidden shrink-0 ${className}`}
      aria-label={alt}
    >
      <img
        src={VERIFIED_BUYER_BADGE_SRC}
        alt={alt}
        draggable={false}
        className={`w-full h-full object-cover scale-[3.35] origin-center pointer-events-none select-none ${
          blend ? 'mix-blend-screen' : ''
        }`}
      />
    </span>
  );
}

export function AdminBadgeIcon({
  className = 'w-20 h-[38px]',
  alt = 'Admin Verified',
}: BadgeIconProps) {
  return (
    <span
      className={`relative inline-flex items-center justify-center overflow-hidden shrink-0 ${className}`}
      aria-label={alt}
    >
      <img
        src={ADMIN_BADGE_SRC}
        alt={alt}
        draggable={false}
        className="w-full h-full object-cover scale-[1.68] origin-[50.7%_45.3%] pointer-events-none select-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]"
      />
    </span>
  );
}
