import {useEffect} from 'react';

interface RemoteControlOptions {
  onBack: () => boolean; // returns true if handled
  onChannelUp?: () => void;
  onChannelDown?: () => void;
  onHome?: () => void;
  onDigit?: (digit: string) => void;
  onConfirmDigit?: () => boolean;
}

const FOCUSABLE_SELECTOR = [
  'button:not(:disabled)',
  'a[href]',
  'input:not(:disabled):not([type="hidden"])',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  '[tabindex="0"]',
].join(',');

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = window.getComputedStyle(el);
  if (style.visibility === 'hidden' || style.display === 'none' || style.opacity === '0') {
    return false;
  }
  return true;
}

function getActiveScope(): HTMLElement {
  const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"]');
  if (dialogs.length > 0) {
    return dialogs[dialogs.length - 1];
  }
  return document.body;
}

function isTypingInput(el: HTMLElement | null): boolean {
  if (!el) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName === 'INPUT') {
    const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
    return type !== 'checkbox' && type !== 'radio' && type !== 'button' && type !== 'submit';
  }
  return false;
}

function findNextFocusable(
  current: HTMLElement | null,
  direction: 'up' | 'down' | 'left' | 'right',
  scope: HTMLElement,
): HTMLElement | null {
  const candidates = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el !== current && isVisible(el),
  );

  if (candidates.length === 0) return null;

  if (!current || !scope.contains(current)) {
    return candidates[0];
  }

  const origin = current.getBoundingClientRect();
  const originCx = origin.left + origin.width / 2;
  const originCy = origin.top + origin.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;

    const dx = cx - originCx;
    const dy = cy - originCy;

    let primary = 0;
    let secondary = 0;
    let inDirection = false;

    if (direction === 'up') {
      inDirection = dy < -4;
      primary = -dy;
      secondary = Math.abs(dx);
    } else if (direction === 'down') {
      inDirection = dy > 4;
      primary = dy;
      secondary = Math.abs(dx);
    } else if (direction === 'left') {
      inDirection = dx < -4;
      primary = -dx;
      secondary = Math.abs(dy);
    } else if (direction === 'right') {
      inDirection = dx > 4;
      primary = dx;
      secondary = Math.abs(dy);
    }

    if (!inDirection) continue;

    // Heavily favor elements aligned along the travel axis (perfect for 5×3 grids & sidebars)
    const alignedBonus =
      (direction === 'left' || direction === 'right') &&
      r.bottom > origin.top + 4 &&
      r.top < origin.bottom - 4
        ? 0.55
        : (direction === 'up' || direction === 'down') &&
            r.right > origin.left + 4 &&
            r.left < origin.right - 4
          ? 0.55
          : 1;

    const score = (primary + secondary * 2.2) * alignedBonus;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  return best;
}

export function useRemoteControl({
  onBack,
  onChannelUp,
  onChannelDown,
  onHome,
  onDigit,
  onConfirmDigit,
}: RemoteControlOptions) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = isTypingInput(target);
      const isRange =
        target?.tagName === 'INPUT' && (target as HTMLInputElement).type === 'range';
      const inFullscreen = Boolean(document.fullscreenElement);

      // Hardware Smart TV Back keys (LG webOS 461, Samsung Tizen 10009, Android TV BrowserBack/GoBack)
      const isBackKey =
        e.key === 'Escape' ||
        e.key === 'BrowserBack' ||
        e.key === 'GoBack' ||
        e.key === 'XF86Back' ||
        e.keyCode === 461 ||
        e.keyCode === 10009 ||
        (e.key === 'Backspace' && !typing);

      if (isBackKey) {
        if (inFullscreen) return; // let browser exit fullscreen first
        const handled = onBack();
        if (handled) {
          e.preventDefault();
        }
        return;
      }

      // TV Home button
      if (e.key === 'BrowserHome' && onHome) {
        e.preventDefault();
        onHome();
        return;
      }

      // Channel Up / Down hardware remote buttons & PageUp / PageDown
      if (
        e.key === 'ChannelUp' ||
        e.key === 'PageUp' ||
        e.keyCode === 427
      ) {
        if (onChannelUp && !typing) {
          e.preventDefault();
          onChannelUp();
          return;
        }
      }
      if (
        e.key === 'ChannelDown' ||
        e.key === 'PageDown' ||
        e.keyCode === 428
      ) {
        if (onChannelDown && !typing) {
          e.preventDefault();
          onChannelDown();
          return;
        }
      }

      // Hardware Media buttons
      if (e.key === 'MediaPlayPause' || e.key === 'MediaPlay' || e.key === 'MediaPause') {
        const video = document.querySelector('video');
        if (video) {
          e.preventDefault();
          if (e.key === 'MediaPlay') {
            video.play().catch(() => undefined);
          } else if (e.key === 'MediaPause') {
            video.pause();
          } else if (video.paused) {
            video.play().catch(() => undefined);
          } else {
            video.pause();
          }
          return;
        }
      }

      if (e.key === 'AudioVolumeMute' || e.key === 'VolumeMute') {
        const video = document.querySelector('video');
        if (video) {
          e.preventDefault();
          video.muted = !video.muted;
          return;
        }
      }

      // Confirm numeric channel zap with Enter
      if (e.key === 'Enter' && onConfirmDigit && onConfirmDigit()) {
        e.preventDefault();
        return;
      }

      // Numeric direct channel zapping (0-9) when not typing inside an input or modal
      if (
        /^[0-9]$/.test(e.key) &&
        !typing &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        onDigit &&
        document.querySelectorAll('[role="dialog"]').length === 0
      ) {
        e.preventDefault();
        onDigit(e.key);
        return;
      }

      // Spatial D-pad Arrow Navigation
      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        if (inFullscreen) return; // fullscreen video handles seeking & channel zapping

        // Allow native cursor movement inside text inputs horizontally, and slider adjustments
        if (isRange && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
        if (typing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
        if (target?.tagName === 'SELECT') return;

        const dir =
          e.key === 'ArrowUp'
            ? 'up'
            : e.key === 'ArrowDown'
              ? 'down'
              : e.key === 'ArrowLeft'
                ? 'left'
                : 'right';

        const scope = getActiveScope();
        const activeEl = document.activeElement as HTMLElement | null;
        const next = findNextFocusable(activeEl, dir, scope);
        if (next) {
          e.preventDefault();
          next.focus({preventScroll: true});
          next.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'smooth'});
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBack, onChannelUp, onChannelDown, onHome, onDigit, onConfirmDigit]);
}
