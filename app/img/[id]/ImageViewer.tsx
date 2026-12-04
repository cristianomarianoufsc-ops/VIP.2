'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';

interface ImageViewerProps {
  imageUrl: string;
  fileName: string;
}

interface TouchPoint {
  x: number;
  y: number;
  startX: number;
  startY: number;
  zone: 'left' | 'right' | null;
  lastMovedAt: number;
}

type TouchGestureMode = 'direction' | 'zoom' | null;
type FlatOrientation = 'portrait' | 'landscape' | 'unknown';

const LANDSCAPE_ENTER_GAMMA = 30;
const LANDSCAPE_EXIT_GAMMA = 20;
// Ignore tiny touch jitter; a deliberate slide locks the image until release.
const TOUCH_MOVEMENT_TOLERANCE_PX = 8;
const TOUCH_PRESSURE_LOCK_THRESHOLD = 0.75;

interface ZoomState {
  scale: number;
  offsetX: number;
  offsetY: number;
}

interface PinchStart extends ZoomState {
  distance: number;
  centerX: number;
  centerY: number;
}

function classifyFlatOrientation(
  alpha: number | null,
  portraitReferenceAlpha: number | null,
): FlatOrientation {
  if (alpha === null || portraitReferenceAlpha === null) return 'unknown';

  const relativeAngle = ((alpha - portraitReferenceAlpha) % 360 + 360) % 360;
  const nearestQuarterTurn = Math.round(relativeAngle / 90) % 4;
  const expectedAngle = nearestQuarterTurn * 90;
  const angleDifference = Math.abs(relativeAngle - expectedAngle);
  const circularDifference = Math.min(angleDifference, 360 - angleDifference);

  if (circularDifference > 25) return 'unknown';
  return nearestQuarterTurn % 2 === 0 ? 'portrait' : 'landscape';
}

function isLandscapeFromRoll(gamma: number, previous: boolean | null): boolean {
  if (previous === true) return gamma >= LANDSCAPE_EXIT_GAMMA;
  if (previous === false) return gamma >= LANDSCAPE_ENTER_GAMMA;
  return gamma > LANDSCAPE_EXIT_GAMMA;
}

export default function ImageViewer({ imageUrl, fileName }: ImageViewerProps) {
  const [isPressed, setIsPressed] = useState(false);
  const [isDesktopBrowser, setIsDesktopBrowser] = useState(true);
  const [isLandscapeMobile, setIsLandscapeMobile] = useState(false);
  const [flatOrientation, setFlatOrientation] = useState<FlatOrientation | null>(null);
  const [orientationSensorBlocked, setOrientationSensorBlocked] = useState(false);
  const [orientationSensorPending, setOrientationSensorPending] = useState(false);
  const [zoom, setZoom] = useState<ZoomState>({ scale: 1, offsetX: 0, offsetY: 0 });
  const [isShaking, setIsShaking] = useState(false);
  const [shakeOffset, setShakeOffset] = useState({ x: 0, y: 0 });
  const zoomRef = useRef(zoom);
  const imageRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const leftTouchTargetRef = useRef<HTMLDivElement>(null);
  const rightTouchTargetRef = useRef<HTMLDivElement>(null);
  const activeTouchPointers = useRef(new Map<number, TouchPoint>());
  const touchMovementLockedRef = useRef(false);
  const isLandscapeMobileRef = useRef(false);
  const hasTouchPointerRef = useRef(false);
  const physicalLandscapeRef = useRef<boolean | null>(null);
  const portraitReferenceAlphaRef = useRef<number | null>(null);
  const flatDeviceRef = useRef(false);
  const flatExitTimeoutRef = useRef<number | null>(null);
  const orientationSensorStartedRef = useRef(false);
  const orientationSensorAttachedRef = useRef(false);
  const orientationSensorReadyRef = useRef(false);
  const orientationSensorTimeoutRef = useRef<number | null>(null);
  const orientationPollingRef = useRef<number | null>(null);
  const pinchStart = useRef<PinchStart | null>(null);
  const gestureMode = useRef<TouchGestureMode>(null);
  const shakeTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (shakeTimeout.current) clearTimeout(shakeTimeout.current);
  }, []);

  useEffect(() => {
    const navigatorWithHints = navigator as Navigator & {
      userAgentData?: { mobile?: boolean };
    };
    const mobileUserAgent = /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
    const reportsMobile = typeof navigatorWithHints.userAgentData?.mobile === 'boolean'
      ? navigatorWithHints.userAgentData.mobile
      : mobileUserAgent;
    setIsDesktopBrowser(!reportsMobile);
  }, []);

  const updateOrientation = useCallback(() => {
    const landscapeQuery = window.matchMedia('(orientation: landscape)');
    const coarsePointerQuery = window.matchMedia('(pointer: coarse)');
    const screenOrientation = window.screen.orientation;
    const legacyOrientation = (window as Window & { orientation?: number }).orientation;
    const visualViewport = window.visualViewport;
    const hasTouchInput =
      hasTouchPointerRef.current ||
      navigator.maxTouchPoints > 0 ||
      'ontouchstart' in window ||
      coarsePointerQuery.matches;
    const screenIsLandscape =
      landscapeQuery.matches ||
      window.innerWidth > window.innerHeight ||
      Boolean(visualViewport && visualViewport.width > visualViewport.height) ||
      Boolean(screenOrientation?.type.startsWith('landscape')) ||
      screenOrientation?.angle === 90 ||
      screenOrientation?.angle === 270 ||
      (typeof legacyOrientation === 'number' && Math.abs(legacyOrientation) === 90) ||
      window.screen.width > window.screen.height;
    const orientationIsKnownFromDevice = physicalLandscapeRef.current !== null;
    const nextIsLandscapeMobile =
      hasTouchInput &&
      (orientationIsKnownFromDevice
        ? physicalLandscapeRef.current === true
        : screenIsLandscape);

    if (nextIsLandscapeMobile !== isLandscapeMobileRef.current) {
      isLandscapeMobileRef.current = nextIsLandscapeMobile;
      setIsLandscapeMobile(nextIsLandscapeMobile);
    }
  }, []);

  const handleDeviceOrientation = useCallback((event: DeviceOrientationEvent) => {
    if (typeof event.beta !== 'number' || typeof event.gamma !== 'number') return;

    const alpha = typeof event.alpha === 'number' && Number.isFinite(event.alpha)
      ? event.alpha
      : null;

    if (!orientationSensorReadyRef.current) {
      orientationSensorReadyRef.current = true;
      setOrientationSensorPending(false);
      setOrientationSensorBlocked(false);
      if (orientationSensorTimeoutRef.current !== null) {
        window.clearTimeout(orientationSensorTimeoutRef.current);
        orientationSensorTimeoutRef.current = null;
      }
    }

    const beta = Math.abs(event.beta);
    const gamma = Math.abs(event.gamma);
    const previous = physicalLandscapeRef.current;

    // A flat phone has no gravity-based portrait/landscape signal. Compare its
    // in-plane rotation with the last clearly upright portrait reading instead.
    if (beta < 25 && gamma < 25) {
      if (flatExitTimeoutRef.current !== null) {
        window.clearTimeout(flatExitTimeoutRef.current);
        flatExitTimeoutRef.current = null;
      }
      flatDeviceRef.current = true;
      const nextFlatOrientation = classifyFlatOrientation(alpha, portraitReferenceAlphaRef.current);
      setFlatOrientation(nextFlatOrientation);
      const nextIsLandscape = nextFlatOrientation !== 'portrait';
      if (previous !== nextIsLandscape) {
        physicalLandscapeRef.current = nextIsLandscape;
        updateOrientation();
      }
      return;
    }

    if (alpha !== null && beta >= 55 && gamma <= LANDSCAPE_EXIT_GAMMA) {
      portraitReferenceAlphaRef.current = alpha;
    }

    if (flatDeviceRef.current && flatExitTimeoutRef.current === null) {
      flatExitTimeoutRef.current = window.setTimeout(() => {
        flatExitTimeoutRef.current = null;
        flatDeviceRef.current = false;
        setFlatOrientation(null);
      }, 350);
    }

    const next = isLandscapeFromRoll(gamma, previous);

    if (next !== previous) {
      physicalLandscapeRef.current = next;
      updateOrientation();
    }
  }, [updateOrientation]);

  const enableDeviceOrientation = useCallback(() => {
    if (orientationSensorStartedRef.current) return;
    orientationSensorStartedRef.current = true;

    const orientationEvent = (window as Window & {
      DeviceOrientationEvent?: {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
    }).DeviceOrientationEvent;
    if (!orientationEvent) return;

    setOrientationSensorPending(true);
    orientationSensorReadyRef.current = false;
    const attachOrientationListener = () => {
      if (orientationSensorAttachedRef.current) return;
      window.addEventListener('deviceorientation', handleDeviceOrientation, true);
      orientationSensorAttachedRef.current = true;
      orientationSensorTimeoutRef.current = window.setTimeout(() => {
        orientationSensorTimeoutRef.current = null;
        if (!orientationSensorReadyRef.current) {
          setOrientationSensorPending(false);
          setOrientationSensorBlocked(true);
        }
      }, 2500);
    };

    if (typeof orientationEvent.requestPermission === 'function') {
      void orientationEvent.requestPermission()
        .then((permission) => {
          if (permission === 'granted') {
            setOrientationSensorBlocked(false);
            attachOrientationListener();
          } else {
            setOrientationSensorPending(false);
            setOrientationSensorBlocked(true);
          }
        })
        .catch(() => {
          setOrientationSensorPending(false);
          setOrientationSensorBlocked(true);
        });
      return;
    }

    attachOrientationListener();
  }, [handleDeviceOrientation]);

  const startOrientationPolling = useCallback(() => {
    if (orientationPollingRef.current !== null) return;
    orientationPollingRef.current = window.setInterval(updateOrientation, 120);
  }, [updateOrientation]);

  const stopOrientationPolling = useCallback(() => {
    if (orientationPollingRef.current === null) return;
    window.clearInterval(orientationPollingRef.current);
    orientationPollingRef.current = null;
  }, []);

  useEffect(() => {
    const landscapeQuery = window.matchMedia('(orientation: landscape)');
    let frameId: number | null = null;
    let settleTimer: number | null = null;

    const updateAfterRotation = () => {
      updateOrientation();
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(() => {
        frameId = null;
        updateOrientation();
      });
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        settleTimer = null;
        updateOrientation();
      }, 150);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') updateAfterRotation();
    };

    updateAfterRotation();
    window.addEventListener('resize', updateAfterRotation);
    window.addEventListener('orientationchange', updateAfterRotation);
    window.addEventListener('pageshow', updateAfterRotation);
    window.screen.orientation?.addEventListener('change', updateAfterRotation);
    window.visualViewport?.addEventListener('resize', updateAfterRotation);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    landscapeQuery.addEventListener('change', updateAfterRotation);

    return () => {
      window.removeEventListener('resize', updateAfterRotation);
      window.removeEventListener('orientationchange', updateAfterRotation);
      window.removeEventListener('pageshow', updateAfterRotation);
      window.screen.orientation?.removeEventListener('change', updateAfterRotation);
      window.visualViewport?.removeEventListener('resize', updateAfterRotation);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      landscapeQuery.removeEventListener('change', updateAfterRotation);
      if (orientationSensorAttachedRef.current) {
        window.removeEventListener('deviceorientation', handleDeviceOrientation, true);
        orientationSensorAttachedRef.current = false;
      }
      if (orientationSensorTimeoutRef.current !== null) {
        window.clearTimeout(orientationSensorTimeoutRef.current);
        orientationSensorTimeoutRef.current = null;
      }
      if (flatExitTimeoutRef.current !== null) {
        window.clearTimeout(flatExitTimeoutRef.current);
        flatExitTimeoutRef.current = null;
      }
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      stopOrientationPolling();
    };
  }, [updateOrientation, stopOrientationPolling, handleDeviceOrientation]);
  const updateZoom = (nextZoom: ZoomState) => {
    zoomRef.current = nextZoom;
    setZoom(nextZoom);
  };

  const stopDirectionalShake = () => {
    if (shakeTimeout.current) clearTimeout(shakeTimeout.current);
    shakeTimeout.current = null;
    setIsShaking(false);
  };

  const triggerDirectionalShake = (deltaX: number, deltaY: number) => {
    const movement = Math.hypot(deltaX, deltaY);
    if (movement < 0.75) return;

    const amplitude = Math.min(7, Math.max(3, movement * 0.5));
    setShakeOffset({ x: (deltaX / movement) * amplitude, y: (deltaY / movement) * amplitude });
    setIsShaking(true);
    if (shakeTimeout.current) clearTimeout(shakeTimeout.current);
    shakeTimeout.current = setTimeout(() => {
      setIsShaking(false);
      shakeTimeout.current = null;
    }, 120);
  };

  const getTouchZone = (x: number, y: number): TouchPoint['zone'] => {
    const isInsideCircle = (target: HTMLDivElement | null) => {
      if (!target) return false;
      const bounds = target.getBoundingClientRect();
      const radius = Math.min(bounds.width, bounds.height) / 2;
      return Math.hypot(x - (bounds.left + bounds.width / 2), y - (bounds.top + bounds.height / 2)) <= radius;
    };

    if (isInsideCircle(leftTouchTargetRef.current)) return 'left';
    if (isInsideCircle(rightTouchTargetRef.current)) return 'right';
    return null;
  };

  const hasRequiredTouchPair = () => {
    if (touchMovementLockedRef.current) return false;
    const zones = new Set(Array.from(activeTouchPointers.current.values(), (point) => point.zone));
    return zones.has('left') && zones.has('right');
  };

  const refreshPressedState = () => {
    setIsPressed(hasRequiredTouchPair());
  };

  const lockOnHighTouchPressure = (event: PointerEvent<HTMLDivElement>) => {
    if (
      event.pointerType === 'touch' &&
      getTouchZone(event.clientX, event.clientY) !== null &&
      Number.isFinite(event.pressure) &&
      event.pressure >= TOUCH_PRESSURE_LOCK_THRESHOLD
    ) {
      touchMovementLockedRef.current = true;
      refreshPressedState();
    }
  };

  const startPinch = () => {
    const points = Array.from(activeTouchPointers.current.values()).slice(0, 2);
    if (points.length < 2) {
      pinchStart.current = null;
      return;
    }

    const [first, second] = points;
    const currentZoom = zoomRef.current;
    pinchStart.current = {
      distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
      centerX: (first.x + second.x) / 2,
      centerY: (first.y + second.y) / 2,
      scale: currentZoom.scale,
      offsetX: currentZoom.offsetX,
      offsetY: currentZoom.offsetY,
    };
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') {
      if (activeTouchPointers.current.size === 0) touchMovementLockedRef.current = false;
      lockOnHighTouchPressure(event);
      event.currentTarget.setPointerCapture(event.pointerId);
      hasTouchPointerRef.current = true;
      const zone = getTouchZone(event.clientX, event.clientY);
      activeTouchPointers.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
        zone,
        lastMovedAt: 0,
      });
      if (zone) enableDeviceOrientation();
      updateOrientation();
      startOrientationPolling();
      refreshPressedState();
      if (activeTouchPointers.current.size === 2) {
        gestureMode.current = null;
        startPinch();
      }
      return;
    }

  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch') return;
    updateOrientation();
    if (!activeTouchPointers.current.has(event.pointerId)) return;
    lockOnHighTouchPressure(event);

    const touchPoint = activeTouchPointers.current.get(event.pointerId);
    if (!touchPoint) return;
    const deltaX = event.clientX - touchPoint.x;
    const deltaY = event.clientY - touchPoint.y;
    const movedFromStart = Math.hypot(event.clientX - touchPoint.startX, event.clientY - touchPoint.startY);
    if (movedFromStart > TOUCH_MOVEMENT_TOLERANCE_PX) touchMovementLockedRef.current = true;
    const now = performance.now();
    const zone = getTouchZone(event.clientX, event.clientY);
    activeTouchPointers.current.set(event.pointerId, { ...touchPoint, x: event.clientX, y: event.clientY, zone, lastMovedAt: now });
    refreshPressedState();
    const pointerEntries = Array.from(activeTouchPointers.current.entries());
    const points = pointerEntries.slice(0, 2).map(([, point]) => point);
    if (points.length < 2 || !pinchStart.current) return;

    const otherPoint = pointerEntries.find(([pointerId]) => pointerId !== event.pointerId)?.[1];
    const otherFingerMoving = Boolean(otherPoint?.lastMovedAt && now - otherPoint.lastMovedAt <= 140);
    const isDirectionalMove = touchPoint.zone === 'left' && !otherFingerMoving;

    if (isDirectionalMove) {
      gestureMode.current = 'direction';
      triggerDirectionalShake(deltaX, deltaY);
      startPinch();
      return;
    }

    stopDirectionalShake();
    if (gestureMode.current === 'direction') {
      gestureMode.current = 'zoom';
      startPinch();
      return;
    }
    gestureMode.current = 'zoom';

    const pinch = pinchStart.current;
    if (!pinch) return;
    const [first, second] = points;
    const distance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
    const nextScale = Math.max(1, Math.min(4, pinch.scale * (distance / pinch.distance)));
    const scaleRatio = nextScale / pinch.scale;
    const midpointX = (first.x + second.x) / 2;
    const midpointY = (first.y + second.y) / 2;
    const bounds = event.currentTarget.getBoundingClientRect();
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;

    let offsetX = midpointX - centerX - scaleRatio * (pinch.centerX - centerX - pinch.offsetX);
    let offsetY = midpointY - centerY - scaleRatio * (pinch.centerY - centerY - pinch.offsetY);
    const image = imageRef.current;
    const maxOffsetX = image ? (image.clientWidth * (nextScale - 1)) / 2 : 0;
    const maxOffsetY = image ? (image.clientHeight * (nextScale - 1)) / 2 : 0;
    offsetX = Math.max(-maxOffsetX, Math.min(maxOffsetX, offsetX));
    offsetY = Math.max(-maxOffsetY, Math.min(maxOffsetY, offsetY));

    updateZoom({ scale: nextScale, offsetX, offsetY });
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') {
      activeTouchPointers.current.delete(event.pointerId);
      if (activeTouchPointers.current.size === 0) {
        stopOrientationPolling();
        touchMovementLockedRef.current = false;
      }
      refreshPressedState();
      stopDirectionalShake();
      gestureMode.current = null;
      if (activeTouchPointers.current.size >= 2) startPinch();
      else pinchStart.current = null;
      return;
    }

    setIsPressed(false);
  };

  const handlePointerLeave = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') setIsPressed(false);
  };

  const flatPositionBlocked = flatOrientation === 'landscape' || flatOrientation === 'unknown';
  const canRevealImage = isPressed && !isDesktopBrowser && !isLandscapeMobile && !flatPositionBlocked && !orientationSensorBlocked && !orientationSensorPending;

  return (
    <div 
      ref={containerRef}
      style={{ 
        backgroundColor: 'black', 
        margin: 0, 
        padding: 0, 
        height: '100vh', 
        width: '100vw', 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center',
        overflow: 'hidden',
        position: 'fixed',
        top: 0,
        left: 0,
        userSelect: 'none',
        WebkitUserSelect: 'none',
        touchAction: 'none'
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onPointerLeave={handlePointerLeave}
      onContextMenu={(e) => e.preventDefault()}
    >
      <style>{`
        @keyframes vip-image-directional-shake {
          0%, 100% { transform: translate3d(0, 0, 0); }
          25% { transform: translate3d(var(--shake-x), var(--shake-y), 0); }
          50% { transform: translate3d(0, 0, 0); }
          75% { transform: translate3d(var(--shake-x-reverse), var(--shake-y-reverse), 0); }
        }
        .vip-image-directional-shake {
          animation: vip-image-directional-shake 90ms linear infinite;
          will-change: transform;
        }
        @media (orientation: landscape) and (hover: none) {
          .vip-protected-image { filter: blur(40px) !important; }
        }
        @media (orientation: portrait) and (hover: none) {
          .vip-protected-image {
            max-width: 90vw !important;
            max-height: 86vh !important;
          }
        }
      `}</style>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', maxWidth: '100%', maxHeight: '100%' }}>
        <div
          className={isShaking ? 'vip-image-directional-shake' : undefined}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            maxWidth: '100%',
            maxHeight: '100%',
            '--shake-x': `${shakeOffset.x}px`,
            '--shake-y': `${shakeOffset.y}px`,
            '--shake-x-reverse': `${-shakeOffset.x}px`,
            '--shake-y-reverse': `${-shakeOffset.y}px`,
          } as CSSProperties}
        >
        <img 
          className="vip-protected-image"
          ref={imageRef}
          src={imageUrl} 
          alt={fileName} 
          style={{ 
            maxWidth: '100%', 
            maxHeight: '100%', 
            objectFit: 'contain',
            display: 'block',
            pointerEvents: 'none',
            filter: canRevealImage ? 'none' : 'blur(40px)',
            transition: canRevealImage ? 'filter 0.15s ease-in-out' : 'none',
            transform: `translate3d(${zoom.offsetX}px, ${zoom.offsetY}px, 0) scale(${zoom.scale})`,
            transformOrigin: 'center center'
          }}
        />
        </div>
        
        {/* Marca d'água de texto permanente */}
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: 'flex',
          flexWrap: 'wrap',
          alignContent: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
          zIndex: 10,
          overflow: 'hidden',
          opacity: 0.3
        }}>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} style={{
              margin: '20px',
              transform: 'rotate(-45deg)',
              color: 'white',
              fontSize: '24px',
              fontWeight: 'bold',
              whiteSpace: 'nowrap',
              fontFamily: 'sans-serif',
              textTransform: 'uppercase'
            }}>
              VIP IMAGE HOST
            </div>
          ))}
        </div>
        
        <div
          ref={leftTouchTargetRef}
          aria-hidden="true"
          style={{
            position: 'fixed',
            top: 'max(12px, env(safe-area-inset-top, 0px))',
            left: 'max(12px, env(safe-area-inset-left, 0px))',
            zIndex: 20,
            width: 'clamp(64px, 18vw, 84px)',
            aspectRatio: '1',
            borderRadius: '50%',
            border: '3px solid #00e676',
            backgroundColor: 'rgba(0, 230, 118, 0.12)',
            boxShadow: '0 0 0 8px rgba(0, 230, 118, 0.08), 0 0 28px rgba(0, 230, 118, 0.24)',
            pointerEvents: 'none',
            opacity: canRevealImage ? 0 : 1,
            transition: 'opacity 0.15s ease-in-out',
          }}
        />
        <div
          ref={rightTouchTargetRef}
          aria-hidden="true"
          style={{
            position: 'fixed',
            bottom: 'max(12px, env(safe-area-inset-bottom, 0px))',
            right: 'max(12px, env(safe-area-inset-right, 0px))',
            zIndex: 20,
            width: 'clamp(64px, 18vw, 84px)',
            aspectRatio: '1',
            borderRadius: '50%',
            border: '3px solid #00e676',
            backgroundColor: 'rgba(0, 230, 118, 0.12)',
            boxShadow: '0 0 0 8px rgba(0, 230, 118, 0.08), 0 0 28px rgba(0, 230, 118, 0.24)',
            pointerEvents: 'none',
            opacity: canRevealImage ? 0 : 1,
            transition: 'opacity 0.15s ease-in-out',
          }}
        />

        {orientationSensorBlocked && (
          <div
            role="status"
            style={{
              position: 'fixed',
              top: '16px',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 31,
              width: 'min(90vw, 420px)',
              boxSizing: 'border-box',
              padding: '11px 14px',
              borderRadius: '12px',
              color: 'white',
              backgroundColor: 'rgba(0, 0, 0, 0.8)',
              fontFamily: 'sans-serif',
              fontSize: '13px',
              lineHeight: 1.45,
              textAlign: 'center',
              pointerEvents: 'none',
            }}
          >
            O navegador bloqueou o acesso à orientação. Permita Movimento e Orientação nas configurações do site e recarregue.
          </div>
        )}

        {!canRevealImage && (
          <>
            <div
              role="status"
              style={{
                position: 'fixed',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                zIndex: 21,
                width: 'min(82vw, 380px)',
                boxSizing: 'border-box',
                color: 'white',
                backgroundColor: 'rgba(0, 0, 0, 0.68)',
                padding: '14px 18px',
                borderRadius: '18px',
                fontFamily: 'sans-serif',
                textAlign: 'center',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                boxShadow: '0 4px 18px rgba(0, 0, 0, 0.5)',
                pointerEvents: 'none',
              }}
            >
              <div style={{ fontSize: '16px', fontWeight: 'bold' }}>
                {isDesktopBrowser ? 'Imagem protegida no modo para computador' : orientationSensorPending ? 'Ativando a detecção da orientação' : flatOrientation === 'unknown' ? 'Levante o celular em retrato para calibrar' : flatOrientation === 'landscape' || isLandscapeMobile ? 'Imagem protegida fora do alinhamento de retrato' : 'Mantenha os dois dedos pressionados ao mesmo tempo'}
              </div>
              <div style={{ marginTop: '8px', fontSize: '13px', lineHeight: 1.4, fontWeight: 'normal' }}>
                {isDesktopBrowser ? 'Abra o VIP em um navegador móvel com o modo para computador desativado.' : orientationSensorPending ? 'Se o navegador pedir acesso a Movimento e Orientação, permita.' : flatOrientation === 'unknown' ? 'Depois de calibrar, você poderá apoiar o celular em retrato. Em paisagem, a imagem fica protegida.' : flatOrientation === 'landscape' || isLandscapeMobile ? 'Mantenha o celular alinhado em retrato. Inclinar de plano até erguido é permitido; virar para o lado não.' : 'No celular, coloque um dedo em cada círculo. Mova o esquerdo para tremer; a pinça controla o zoom. Se o aparelho detectar pressão forte, a imagem bloqueará até soltar os dedos.'}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
