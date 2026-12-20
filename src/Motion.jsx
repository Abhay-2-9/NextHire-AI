import React from 'react';
export function Motion({ reduced, toggle, system }) {
  return (
    <button
      type="button"
      className="motion"
      role="switch"
      aria-checked={reduced || system}
      disabled={system}
      title={system ? 'Reduced motion is enabled on this device' : undefined}
      onClick={toggle}
    >
      <span />
      Reduce Animations
    </button>
  );
}
