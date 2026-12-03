'use client';

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';

interface ImageViewerProps {
  imageUrl: string;
  fileName: string;
}

interface TouchPoint {
  x: number;
  y: number;
  zone: 'left' | 'right' | null;
  lastMovedAt: number;
}

type TouchGestureMode = 'direction' | 'zoom' | null;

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

export default function ImageViewer({ imageUrl, fileName }: ImageViewerProps) {
  const [isPressed, setIsPressed] = useState(false);
  const [isLandscapeMobile, setIsLandscapeMobile] = useState(false);
  const [zoom, setZoom] = useState<ZoomState>({ scale: 1, offsetX: 0, offsetY: 0 });
  const [isShaking, setIsShaking] = useState(false);
  const [shakeOffset, setShakeOffset] = useState({ x: 0, y: 0 });
  const zoomRef = useRef(zoom);
  const imageRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const leftTouchTargetRef = useRef<HTMLDivElement>(null);
  const rightTouchTargetRef = useRef<HTMLDivElement>(null);
  const activeTouchPointers = useRef(new Map<number, TouchPoint>());
  const isLandscapeMobileRef = useRef(false);
  const requireFreshPressRef = useRef(false);
  const pinchStart = useRef<PinchStart | null>(null);
  const gestureMode = useRef<TouchGestureMode>(null);
  const shakeTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (shakeTimeout.current) clearTimeout(shakeTimeout.current);
  }, []);

  useEffect(() => {
    const landscapeQuery = window.matchMedia('(orientation: landscape)');
    const coarsePointerQuery = window.matchMedia('(pointer: coarse)');

    const updateOrientation = () => {
      const hasTouchInput =
        navigator.maxTouchPoints > 0 ||
        'ontouchstart' in window ||
        coarsePointerQuery.matches;
      const screenIsLandscape = window.screen.orientation?.type.startsWith('landscape') ?? false;
      const nextIsLandscapeMobile =
        hasTouchInput &&
        (landscapeQuery.matches ||
          window.innerWidth > window.innerHeight ||
          screenIsLandscape);
      const wasLandscapeMobile = isLandscapeMobileRef.current;

      isLandscapeMobileRef.current = nextIsLandscapeMobile;
      setIsLandscapeMobile(nextIsLandscapeMobile);

      if (nextIsLandscapeMobile && !wasLandscapeMobile) {
        requireFreshPressRef.current = true;
        setIsPressed(false);
        pinchStart.current = null;
        gestureMode.current = null;
        if (shakeTimeout.current) clearTimeout(shakeTimeout.current);
        shakeTimeout.current = null;
        setIsShaking(false);
      } else if (!nextIsLandscapeMobile && activeTouchPointers.current.size === 0) {
        requireFreshPressRef.current = false;
      }
    };

    updateOrientation();
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    window.screen.orientation?.addEventListener('change', updateOrientation);
    window.visualViewport?.addEventListener('resize', updateOrientation);

    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
      window.screen.orientation?.removeEventListener('change', updateOrientation);
      window.visualViewport?.removeEventListener('resize', updateOrientation);
    };
  }, []);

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
    const zones = new Set(Array.from(activeTouchPointers.current.values(), (point) => point.zone));
    return zones.has('left') && zones.has('right');
  };

  const refreshPressedState = () => {
    setIsPressed(
      !isLandscapeMobileRef.current &&
      !requireFreshPressRef.current &&
      hasRequiredTouchPair(),
    );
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
      event.currentTarget.setPointerCapture(event.pointerId);
      if (isLandscapeMobileRef.current) {
        requireFreshPressRef.current = true;
        setIsPressed(false);
        return;
      }
      activeTouchPointers.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
        zone: getTouchZone(event.clientX, event.clientY),
        lastMovedAt: 0,
      });
      refreshPressedState();
      if (activeTouchPointers.current.size === 2) {
        gestureMode.current = null;
        startPinch();
      }
      return;
    }

    if (event.pointerType === 'mouse') setIsPressed(true);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch' || !activeTouchPointers.current.has(event.pointerId)) return;

    const touchPoint = activeTouchPointers.current.get(event.pointerId);
    if (!touchPoint) return;
    const deltaX = event.clientX - touchPoint.x;
    const deltaY = event.clientY - touchPoint.y;
    const now = performance.now();
    activeTouchPointers.current.set(event.pointerId, { ...touchPoint, x: event.clientX, y: event.clientY, lastMovedAt: now });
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
      if (activeTouchPointers.current.size === 0) requireFreshPressRef.current = false;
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

  const canRevealImage = isPressed && !isLandscapeMobile;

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
            transition: 'filter 0.15s ease-in-out',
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
            bottom: '8%',
            left: '8%',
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
            bottom: '8%',
            right: '8%',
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

        {isLandscapeMobile ? (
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
              backgroundColor: 'rgba(0, 0, 0, 0.78)',
              padding: '16px 18px',
              borderRadius: '18px',
              fontFamily: 'sans-serif',
              textAlign: 'center',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              boxShadow: '0 4px 18px rgba(0, 0, 0, 0.5)',
              pointerEvents: 'none',
            }}
          >
            <div style={{ fontSize: '16px', fontWeight: 'bold' }}>
              Volte para a posição vertical
            </div>
            <div style={{ marginTop: '8px', fontSize: '13px', lineHeight: 1.4, fontWeight: 'normal' }}>
              A imagem foi bloqueada. Solte os dedos e pressione os dois círculos novamente.
            </div>
          </div>
        ) : !canRevealImage && (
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
                Mantenha os dois dedos pressionados ao mesmo tempo
              </div>
              <div style={{ marginTop: '8px', fontSize: '13px', lineHeight: 1.4, fontWeight: 'normal' }}>
                No celular, coloque um dedo em cada círculo. Mova o esquerdo para tremer; a pinça controla o zoom.
              </div>
              <div style={{ marginTop: '6px', fontSize: '12px', opacity: 0.8, fontWeight: 'normal' }}>
                No computador, clique e segure para ver.
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
