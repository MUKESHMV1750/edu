import React, { useEffect, useRef, useState } from 'react';
import {
  Globe, ExternalLink, Plus, Edit3, Trash2, Save, X, Image as ImageIcon, CheckCircle2, AlertCircle,
  GripVertical, ArrowLeft, ArrowRight,
} from 'lucide-react';
import api, { getFileUrl } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

export default function StudentsPortal() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [cards, setCards] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoFile, setLogoFile] = useState(null);
  const [previewSrc, setPreviewSrc] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [brokenLogos, setBrokenLogos] = useState({});
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const draggedIdRef = useRef(null);

  const loadCards = async () => {
    try {
      const { data } = await api.get('/department/students-portal');
      setCards(data.cards || []);
      setBrokenLogos({});
    } catch {
      // ignore load failure
    }
  };

  useEffect(() => {
    loadCards();
  }, []);

  useEffect(() => {
    if (!logoFile) {
      setPreviewSrc(logoUrl ? getFileUrl(logoUrl) : '');
      return;
    }
    const objUrl = URL.createObjectURL(logoFile);
    setPreviewSrc(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [logoFile, logoUrl]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setSiteUrl('');
    setLogoUrl('');
    setLogoFile(null);
    setPreviewSrc('');
  };

  const handleEdit = (card) => {
    setNotice(null);
    setEditingId(card.id);
    setTitle(card.title || '');
    setSiteUrl(card.site_url || '');
    setLogoUrl(card.logo_url || '');
    setLogoFile(null);
  };

  const handleDelete = async (card) => {
    if (!window.confirm(`Delete "${card.title}" from Students' Portal?`)) return;
    setNotice(null);
    try {
      await api.delete(`/department/students-portal/${card.id}`);
      if (editingId === card.id) resetForm();
      await loadCards();
      setNotice({ type: 'success', text: `Deleted "${card.title}" card.` });
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to delete portal card.' });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setNotice(null);
    if (!title.trim() || !siteUrl.trim()) {
      return setNotice({ type: 'error', text: 'Title and Site URL are required.' });
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('siteUrl', siteUrl.trim());
      if (logoFile) {
        fd.append('logo', logoFile);
      } else {
        fd.append('logoUrl', logoUrl.trim());
      }

      if (editingId) {
        await api.put(`/department/students-portal/${editingId}`, fd);
        setNotice({ type: 'success', text: `Updated "${title.trim()}" card.` });
      } else {
        await api.post('/department/students-portal', fd);
        setNotice({ type: 'success', text: `Added "${title.trim()}" to Students' Portal.` });
      }

      resetForm();
      await loadCards();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Could not save portal card.' });
    } finally {
      setSaving(false);
    }
  };

  const persistReorder = async (nextCards, previousCards) => {
    setCards(nextCards);
    setNotice(null);
    try {
      const { data } = await api.put('/department/students-portal/reorder', {
        orderedIds: nextCards.map((c) => c.id),
      });
      if (data?.cards) setCards(data.cards);
      setNotice({ type: 'success', text: 'Portal card order updated — students will see cards in this exact order.' });
    } catch (err) {
      setCards(previousCards);
      setNotice({ type: 'error', text: err.response?.data?.error || 'Could not save card order.' });
    }
  };

  const moveCardByIndex = (fromIdx, toIdx) => {
    if (!isAdmin || toIdx < 0 || toIdx >= cards.length || fromIdx === toIdx) return;
    const previous = [...cards];
    const next = [...cards];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    persistReorder(next, previous);
  };

  const handleDropOnCard = (targetId, e) => {
    const sourceId = draggedIdRef.current || draggedId || e?.dataTransfer?.getData('text/plain');
    draggedIdRef.current = null;
    setDraggedId(null);
    setDragOverId(null);
    if (!isAdmin || !sourceId || sourceId === targetId) {
      return;
    }
    const fromIdx = cards.findIndex((c) => c.id === sourceId);
    const toIdx = cards.findIndex((c) => c.id === targetId);
    moveCardByIndex(fromIdx, toIdx);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">Students&apos; Portal</h1>
        <p className="text-xs text-gray-400 mt-0.5">
          {isAdmin
            ? "Add, edit, delete, or drag and move Students' Portal cards to set the order shown to students"
            : 'Click any portal card below to open the official website'}
        </p>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold border flex items-center gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-rose-50 text-rose-600 border-rose-200'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Admin-only Add / Edit Form */}
      {isAdmin && (
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-100 p-5 sm:p-6 shadow-card space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center">
                {editingId ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </span>
              {editingId ? "Edit Students' Portal Card" : "Add Students' Portal Card"}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-appBg text-xs font-bold text-gray-500 hover:text-slateDark"
              >
                <X className="w-3.5 h-3.5" /> Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slateDark mb-1.5">
                Title <span className="text-rose-500">*</span>
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Annamalai University Official Portal"
                className="w-full h-11 px-3.5 rounded-xl bg-appBg border border-slate-200 font-semibold text-slateDark focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slateDark mb-1.5">
                Site URL <span className="text-rose-500">*</span>
              </label>
              <input
                required
                value={siteUrl}
                onChange={(e) => setSiteUrl(e.target.value)}
                placeholder="https://annamalaiuniversity.ac.in"
                className="w-full h-11 px-3.5 rounded-xl bg-appBg border border-slate-200 font-semibold text-slateDark focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slateDark mb-1.5">Upload Logo (PNG / JPG / SVG)</label>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.svg"
                onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                className="w-full text-xs file:mr-2.5 file:py-2 file:px-3.5 file:rounded-full file:border-0 file:bg-brandSoft file:text-brand file:font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slateDark mb-1.5">Or Logo Image URL</label>
              <input
                value={logoUrl}
                onChange={(e) => {
                  setLogoFile(null);
                  setLogoUrl(e.target.value);
                }}
                placeholder="https://example.com/logo.png (optional)"
                className="w-full h-11 px-3.5 rounded-xl bg-appBg border border-slate-200 font-semibold text-slateDark focus:border-brand focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl border border-slate-200 bg-appBg flex items-center justify-center overflow-hidden shrink-0">
                {previewSrc ? (
                  <img src={previewSrc} alt="Logo preview" loading="lazy" decoding="async" className="w-full h-full object-contain p-1" />
                ) : (
                  <ImageIcon className="w-5 h-5 text-gray-400" />
                )}
              </div>
              <span className="text-[11px] text-gray-400 font-medium">
                {previewSrc ? 'Logo Preview Ready' : 'Upload a logo or paste a logo URL'}
              </span>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab disabled:opacity-60 transition"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : editingId ? 'Update Portal Card' : 'Add Portal Card'}
            </button>
          </div>
        </form>
      )}

      {/* Portal Cards Grid */}
      {cards.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-10 text-center shadow-card">
          <div className="w-12 h-12 rounded-2xl bg-brandSoft text-brand flex items-center justify-center mx-auto mb-3">
            <Globe className="w-6 h-6" />
          </div>
          <p className="text-sm font-extrabold text-slateDark">No Students&apos; Portal cards added yet</p>
          <p className="text-xs text-gray-400 mt-1">
            {isAdmin
              ? 'Use the form above to add website cards with logo, title, and URL.'
              : 'Once Admin adds portal links, they will appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {isAdmin && cards.length > 1 && (
            <div className="flex items-center gap-2 text-xs font-bold text-gray-500">
              <GripVertical className="w-4 h-4 text-brand" />
              <span>Drag and drop any card (or use arrow buttons) to change the display order for students</span>
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {cards.map((card, idx) => {
              const imgSrc = card.logo_url && !brokenLogos[card.id] ? getFileUrl(card.logo_url) : '';
              const isDragging = draggedId === card.id;
              const isDragTarget = dragOverId === card.id && draggedId !== card.id;

              return (
                <div
                  key={card.id}
                  draggable={isAdmin}
                  onDragStart={(e) => {
                    if (!isAdmin) return;
                    draggedIdRef.current = card.id;
                    setDraggedId(card.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', card.id);
                  }}
                  onDragOver={(e) => {
                    if (!isAdmin) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverId !== card.id) setDragOverId(card.id);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget) && dragOverId === card.id) {
                      setDragOverId(null);
                    }
                  }}
                  onDrop={(e) => {
                    if (!isAdmin) return;
                    e.preventDefault();
                    handleDropOnCard(card.id, e);
                  }}
                  onDragEnd={() => {
                    draggedIdRef.current = null;
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  className={`bg-white rounded-2xl border shadow-card transition-all flex flex-col overflow-hidden ${
                    isAdmin ? 'cursor-grab active:cursor-grabbing' : ''
                  } ${
                    isDragging
                      ? 'opacity-50 scale-[0.98] border-brand'
                      : isDragTarget
                      ? 'ring-2 ring-brand border-brand bg-brandSoft/20 -translate-y-0.5'
                      : 'border-slate-100 hover:shadow-lg hover:-translate-y-0.5'
                  }`}
                >
                  {isAdmin && (
                    <div className="px-3 py-1.5 bg-appBg/70 border-b border-slate-100 flex items-center justify-between gap-1">
                      <span className="inline-flex items-center text-gray-400" title="Drag card to reorder">
                        <GripVertical className="w-4 h-4" />
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveCardByIndex(idx, idx - 1)}
                          title="Move earlier"
                          className="w-6 h-6 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slateDark hover:text-brand disabled:opacity-35"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === cards.length - 1}
                          onClick={() => moveCardByIndex(idx, idx + 1)}
                          title="Move later"
                          className="w-6 h-6 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slateDark hover:text-brand disabled:opacity-35"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}

                  <a
                    href={card.site_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    draggable={false}
                    className="p-5 flex-1 flex flex-col items-center text-center gap-3 group"
                  >
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-appBg border border-slate-100 flex items-center justify-center overflow-hidden p-2 group-hover:border-brand/30 transition">
                      {imgSrc ? (
                        <img
                          src={imgSrc}
                          alt={card.title}
                          loading="lazy"
                          decoding="async"
                          draggable={false}
                          onError={() => setBrokenLogos((prev) => ({ ...prev, [card.id]: true }))}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <Globe className="w-8 h-8 text-brand" />
                      )}
                    </div>
                    <div className="min-w-0 w-full space-y-1">
                      <h3 className="font-extrabold text-xs sm:text-sm text-slateDark group-hover:text-brand transition line-clamp-2 break-words">
                        {card.title}
                      </h3>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand">
                        Visit Site <ExternalLink className="w-3 h-3" />
                      </span>
                    </div>
                  </a>

                  {isAdmin && (
                    <div className="px-3 py-2.5 bg-appBg/80 border-t border-slate-100 flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleEdit(card)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-full bg-white border border-slate-200 hover:border-brand text-slateDark hover:text-brand text-[11px] font-bold transition"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(card)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-full bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white text-[11px] font-bold transition"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
