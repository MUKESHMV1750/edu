import React, { useEffect, useState } from 'react';
import { Download, Maximize2, Image as ImageIcon, X } from 'lucide-react';
import api, { getFileUrl } from '../../services/api';

export default function StudentTimetable() {
  const [timetableImages, setTimetableImages] = useState([]);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  useEffect(() => {
    api.get('/timetable/images').then((r) => setTimetableImages(r.data.images || [])).catch(() => {});
  }, []);

  const latestImage = timetableImages[0] || null;

  const handleDownloadImage = () => {
    if (!latestImage) return;
    const link = document.createElement('a');
    link.href = getFileUrl(latestImage.image_url);
    link.download = latestImage.file_name || `Timetable_Sem${latestImage.semester}_${latestImage.section}.png`;
    link.target = '_blank';
    link.click();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">My Timetable</h1>
        <p className="text-xs text-gray-400 mt-0.5">Official uploaded timetable image for your semester and section</p>
      </div>

      {/* Uploaded Timetable Image Section */}
      <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-brandSoft text-brand flex items-center justify-center shrink-0">
              <ImageIcon className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-extrabold text-sm text-slateDark">Official Class Timetable Image</h2>
              {latestImage ? (
                <p className="text-xs text-gray-400">
                  {latestImage.academic_year} • Semester {latestImage.semester} • Batch {latestImage.section}
                </p>
              ) : (
                <p className="text-xs text-gray-400">Latest timetable published by your department staff</p>
              )}
            </div>
          </div>

          {latestImage && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setFullscreenOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-appBg hover:bg-brandSoft text-slateDark hover:text-brand text-xs font-bold transition"
              >
                <Maximize2 className="w-3.5 h-3.5" /> View Fullscreen
              </button>
              <button
                onClick={handleDownloadImage}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab transition"
              >
                <Download className="w-3.5 h-3.5" /> Download Timetable
              </button>
            </div>
          )}
        </div>

        {!latestImage ? (
          <div className="p-8 rounded-2xl bg-appBg border border-dashed border-slate-200 text-center space-y-1">
            <p className="text-xs font-bold text-slateDark">No timetable image is available yet for your semester and section.</p>
            <p className="text-[11px] text-gray-400">Once Staff or Admin uploads the timetable image, it will appear here automatically.</p>
          </div>
        ) : (
          <div className="rounded-2xl overflow-hidden border border-slate-100 bg-appBg">
            <img
              src={getFileUrl(latestImage.image_url)}
              alt={`Timetable Sem ${latestImage.semester} Sec ${latestImage.section}`}
              loading="lazy"
              decoding="async"
              className="w-full max-h-[520px] object-contain mx-auto cursor-pointer"
              onClick={() => setFullscreenOpen(true)}
            />
          </div>
        )}
      </div>

      {/* Fullscreen Modal */}
      {fullscreenOpen && latestImage && (
        <div className="fixed inset-0 z-50 bg-slateDark/90 backdrop-blur-sm flex flex-col p-4">
          <div className="flex items-center justify-between text-white pb-3">
            <p className="text-sm font-extrabold">
              Timetable — Semester {latestImage.semester} Section {latestImage.section} ({latestImage.academic_year})
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={handleDownloadImage}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-brand text-white text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" /> Download
              </button>
              <button
                onClick={() => setFullscreenOpen(false)}
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div className="flex-1 flex items-center justify-center overflow-auto">
            <img
              src={getFileUrl(latestImage.image_url)}
              alt="Fullscreen Timetable"
              loading="lazy"
              decoding="async"
              className="max-w-full max-h-full rounded-2xl shadow-2xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
