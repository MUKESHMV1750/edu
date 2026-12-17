import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Radio } from 'lucide-react';

export default function LiveSlideStage({
  liveClass,
  slideNumber = 1,
  initialFullscreen = false,
  keepFullscreenOnAttempt = false,
  onExitFullscreen = null,
  reenterTrigger = 0,
  overlay = null,
  headerExtra = null,
  topActions = null,
  footerControls = null,
}) {
  const containerRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(initialFullscreen));
  const programmaticExitRef = useRef(false);
  const nativeEnteredRef = useRef(false);

  const requestNativeFullscreen = async () => {
    try {
      if (containerRef.current?.requestFullscreen && !document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
        nativeEnteredRef.current = true;
      }
    } catch {
      // CSS fixed-inset fullscreen stays active if native Fullscreen API is restricted
    }
  };

  useEffect(() => {
    if (!initialFullscreen) return;
    setIsFullscreen(true);
    requestNativeFullscreen();
  }, [initialFullscreen, liveClass?.id, reenterTrigger]);

  useEffect(() => {
    const onFsChange = () => {
      const nowNativeFs = Boolean(document.fullscreenElement);
      if (nowNativeFs) {
        nativeEnteredRef.current = true;
        setIsFullscreen(true);
        return;
      }
      if (nativeEnteredRef.current) {
        nativeEnteredRef.current = false;
        if (!programmaticExitRef.current && onExitFullscreen) {
          if (keepFullscreenOnAttempt) {
            setIsFullscreen(true);
          } else {
            setIsFullscreen(false);
          }
          onExitFullscreen();
        } else {
          setIsFullscreen(false);
        }
        programmaticExitRef.current = false;
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [onExitFullscreen, keepFullscreenOnAttempt]);

  const toggleFullscreen = async () => {
    if (!isFullscreen) {
      await requestNativeFullscreen();
      setIsFullscreen(true);
    } else if (keepFullscreenOnAttempt && onExitFullscreen) {
      // Student attempting to exit fullscreen triggers Exit Attempt Warning Popup while remaining in class
      onExitFullscreen();
    } else {
      programmaticExitRef.current = true;
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore
      }
      nativeEnteredRef.current = false;
      setIsFullscreen(false);
      if (onExitFullscreen) {
        onExitFullscreen();
      }
      programmaticExitRef.current = false;
    }
  };

  if (!liveClass) return null;

  const slides = liveClass.slides || [];
  const total = liveClass.total_slides || slides.length || 1;
  const clamped = Math.max(1, Math.min(Number(slideNumber) || 1, total));
  const slideObj = slides[clamped - 1] || slides[0];

  return (
    <div
      ref={containerRef}
      className={`relative hero-gradient text-white overflow-hidden border border-indigo-900/30 flex flex-col justify-between ${
        isFullscreen
          ? 'fixed inset-0 z-50 rounded-none min-h-screen'
          : 'rounded-[28px] shadow-phone'
      }`}
    >
      {/* Top Presenter Bar */}
      <div className="px-4 sm:px-5 py-3.5 glass-panel flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Radio
            className={`w-4 h-4 shrink-0 ${
              liveClass.status === 'live' ? 'text-rose-500 animate-pulse' : 'text-slate-400'
            }`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-extrabold text-sm truncate">{liveClass.title}</h3>
              {headerExtra}
            </div>
            <p className="text-[11px] text-indigo-200 truncate">
              {liveClass.subject_code} {liveClass.staff_name ? `• ${liveClass.staff_name}` : ''} &bull; Code:{' '}
              {liveClass.session_code}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {topActions}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </button>
        </div>
      </div>

      {/* Identical PPT Slide Stage for Staff & Student */}
      <div className={`p-4 sm:p-8 flex-1 flex flex-col justify-center ${isFullscreen ? 'min-h-0' : 'min-h-[280px] sm:min-h-[340px]'}`}>
        <div
          className={`mx-auto w-full bg-white text-slateDark rounded-2xl p-5 sm:p-8 shadow-2xl flex flex-col justify-center ${
            isFullscreen ? 'max-w-5xl min-h-[60vh]' : 'max-w-3xl min-h-[220px] sm:min-h-[260px]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs font-bold text-brand mb-3">
            <span>Annamalai University &bull; Dept. of CSE</span>
            <span className="px-2.5 py-0.5 rounded-full bg-brandSoft text-brand">
              Slide {clamped} of {total}
            </span>
          </div>
          <h2 className="text-lg sm:text-2xl font-extrabold text-slateDark mb-3 sm:mb-4 break-words">
            {slideObj?.title || liveClass.title}
          </h2>
          <ul className="space-y-2 text-xs sm:text-sm text-gray-600 list-disc pl-5 break-words">
            {(slideObj?.bullets || []).map((b, idx) => (
              <li key={idx}>{b}</li>
            ))}
          </ul>
        </div>

        {footerControls && (
          <div className={`mx-auto w-full mt-5 ${isFullscreen ? 'max-w-5xl' : 'max-w-3xl'}`}>
            {footerControls}
          </div>
        )}
      </div>

      {/* Overlay (Exit Attempt Warning Popup renders inside fullscreen container) */}
      {overlay}
    </div>
  );
}
