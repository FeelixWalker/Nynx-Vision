import { memo, useId } from 'react';
import titanium from '../assets/brand/vision-eye.webp';
import iris from '../assets/brand/vision-iris.png';
import './NynxVisionMark.css';

// The two strips share eleven shutter positions from the cinematic Three.js eye.
export const NynxVisionMark = memo(function NynxVisionMark({ className = '', color = 'currentColor' }: { className?: string; color?: string }) {
  const mask = 'vision-iris-' + useId().replace(/[^a-z0-9]/gi, '');
  return <svg className={`nynx-vision-mark ${className}`} style={{ color }} viewBox="0 0 320 160" aria-hidden="true" focusable="false" data-emblem="vision-eye">
    <defs>
      <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="320" height="1760" style={{ maskType: 'alpha' }}>
        <image href={iris} width="320" height="1760" />
      </mask>
    </defs>
    <svg width="320" height="160" overflow="hidden">
      <g className="vision-eye-shutter">
        <image href={titanium} width="320" height="1760" />
        <rect width="320" height="1760" fill="currentColor" mask={`url(#${mask})`} />
      </g>
    </svg>
  </svg>;
});
