'use client';

import { useRef, useState, type PointerEvent } from 'react';

interface ImageViewerProps {
  imageUrl: string;
  fileName: string;
}

interface TouchPoint {
  x: number;
  y: number;
}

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
  const [zoom, setZoom] = useState<ZoomState>({ scale: 1, offsetX: 0, offsetY: 0 });
  const zoomRef = useRef(zoom);
  const imageRef = useRef<HTMLImageElement>(null);
  const activeTouchPointers = useRef(new Map<number, TouchPoint>());
  const pinchStart = useRef<PinchStart | null>(null);

  const updateZoom = (nextZoom: ZoomState) => {
    zoomRef.current = nextZoom;
    setZoom(nextZoom);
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
      activeTouchPointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      setIsPressed(activeTouchPointers.current.size >= 2);
      if (activeTouchPointers.current.size === 2) startPinch();
      return;
    }

    if (event.pointerType === 'mouse') setIsPressed(true);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch' || !activeTouchPointers.current.has(event.pointerId)) return;

    activeTouchPointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = Array.from(activeTouchPointers.current.values()).slice(0, 2);
    const pinch = pinchStart.current;
    if (points.length < 2 || !pinch) return;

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
      setIsPressed(activeTouchPointers.current.size >= 2);
      if (activeTouchPointers.current.size >= 2) startPinch();
      else pinchStart.current = null;
      return;
    }

    setIsPressed(false);
  };

  const handlePointerLeave = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') setIsPressed(false);
  };

  return (
    <div 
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
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', maxWidth: '100%', maxHeight: '100%' }}>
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
            filter: isPressed ? 'none' : 'blur(40px)',
            transition: 'filter 0.15s ease-in-out',
            transform: `translate3d(${zoom.offsetX}px, ${zoom.offsetY}px, 0) scale(${zoom.scale})`,
            transformOrigin: 'center center'
          }}
        />
        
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
        
        {!isPressed && (
          <div style={{
            position: 'absolute',
            zIndex: 15,
            color: 'white',
            backgroundColor: 'rgba(0,0,0,0.6)',
            padding: '12px 24px',
            borderRadius: '30px',
            fontFamily: 'sans-serif',
            fontSize: '16px',
            fontWeight: 'bold',
            pointerEvents: 'none',
            textAlign: 'center',
            border: '1px solid rgba(255,255,255,0.2)',
            boxShadow: '0 4px 15px rgba(0,0,0,0.5)'
          }}>
            Segure para ver · 2 dedos no celular
          </div>
        )}
      </div>
    </div>
  );
}
