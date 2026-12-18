import React, { useEffect, useState } from 'react';
import { BookOpen, Download, Eye, ExternalLink, FileText, Search, X } from 'lucide-react';
import api, { getFileUrl } from '../../services/api';

const CATEGORIES = ['All', 'Lecture Notes', 'Question Papers', 'PPT Slides', 'Reference Material'];

function formatFileSize(bytes) {
  const num = Number(bytes || 0);
  if (!num) return '';
  if (num < 1024 * 1024) return `${Math.max(1, Math.round(num / 1024))} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

export default function StudentMaterialsAndFeedback() {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [previewMaterial, setPreviewMaterial] = useState(null);

  const loadMaterials = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/department/materials');
      setMaterials((data.materials || []).filter((m) => Boolean(m.file_path)));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMaterials();
  }, []);

  const handleDownload = async (m) => {
    const url = getFileUrl(m.file_path);
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error('Download failed');
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = m.file_name || `${m.title || 'study-material'}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const filteredMaterials = materials.filter((m) => {
    const matchesCat = categoryFilter === 'All' || m.category === categoryFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      (m.title || '').toLowerCase().includes(q) ||
      (m.subject_code || '').toLowerCase().includes(q) ||
      (m.subject_name || '').toLowerCase().includes(q) ||
      (m.file_name || '').toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">Study Materials</h1>
        <p className="text-xs text-gray-400 mt-0.5">
          View and download PDF lecture notes and question papers uploaded by faculty
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-4 sm:p-5 shadow-card space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                  categoryFilter === cat
                    ? 'bg-brand text-white shadow-fab'
                    : 'bg-appBg text-gray-500 hover:text-brand'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subject, title, PDF..."
              className="w-full h-10 pl-9 pr-3.5 rounded-xl bg-appBg border border-slate-200 text-xs font-semibold text-slateDark focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-gray-400 font-semibold">
            Loading study materials...
          </div>
        ) : filteredMaterials.length === 0 ? (
          <div className="py-12 px-4 rounded-2xl bg-appBg border border-dashed border-slate-200 text-center space-y-1.5">
            <BookOpen className="w-8 h-8 text-brand mx-auto opacity-75" />
            <p className="text-sm font-extrabold text-slateDark">No PDF Study Materials Available</p>
            <p className="text-xs text-gray-400">
              {materials.length === 0
                ? 'Uploaded PDF notes and question papers from your staff will appear here.'
                : 'No materials match your search or category filter.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredMaterials.map((m) => (
              <div
                key={m.id}
                className="p-4 rounded-2xl bg-appBg border border-slate-100 flex flex-col justify-between gap-4 hover:border-brand/30 transition"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-brandSoft text-brand text-[10px] font-extrabold uppercase">
                      {m.category} &bull; {m.subject_code}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-gray-500 text-[10px] font-bold">
                      Sem {m.semester}
                    </span>
                  </div>

                  <h3 className="font-extrabold text-sm text-slateDark break-words">{m.title}</h3>
                  {m.description && (
                    <p className="text-xs text-gray-500 line-clamp-2">{m.description}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-gray-400 font-semibold">
                    <span className="inline-flex items-center gap-1 text-slateDark truncate max-w-full">
                      <FileText className="w-3.5 h-3.5 text-brand shrink-0" />
                      {m.file_name}
                    </span>
                    {formatFileSize(m.file_size) && <span>&bull; {formatFileSize(m.file_size)}</span>}
                    {m.uploaded_by_name && <span>&bull; By {m.uploaded_by_name}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => setPreviewMaterial(m)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-white border border-slate-200 hover:border-brand text-xs font-bold text-slateDark hover:text-brand transition"
                  >
                    <Eye className="w-3.5 h-3.5" /> View PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(m)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab transition"
                  >
                    <Download className="w-3.5 h-3.5" /> Download PDF
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* In-page PDF Viewer Modal */}
      {previewMaterial && (
        <div className="fixed inset-0 z-50 bg-slateDark/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-extrabold text-sm text-slateDark truncate">{previewMaterial.title}</h3>
                <p className="text-[11px] text-gray-400 truncate">
                  {previewMaterial.subject_code} &bull; {previewMaterial.file_name}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={getFileUrl(previewMaterial.file_path)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-appBg border border-slate-200 text-xs font-bold text-slateDark hover:text-brand"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Tab
                </a>
                <button
                  type="button"
                  onClick={() => handleDownload(previewMaterial)}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-brand text-white text-xs font-bold hover:bg-brandDark"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMaterial(null)}
                  className="p-1.5 rounded-full bg-appBg text-gray-500 hover:text-slateDark"
                  aria-label="Close PDF preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              title={previewMaterial.title}
              src={getFileUrl(previewMaterial.file_path)}
              className="w-full flex-1 bg-slate-50"
            />
          </div>
        </div>
      )}
    </div>
  );
}
