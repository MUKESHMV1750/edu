import React, { useEffect, useState } from 'react';
import { Trash2, Upload, Image as ImageIcon, Eye, X, Download } from 'lucide-react';
import api, { getFileUrl } from '../../services/api';

const YEARS = [
  { value: 'Year 1', label: '1st Year' },
  { value: 'Year 2', label: '2nd Year' },
  { value: 'Year 3', label: '3rd Year' },
  { value: 'Year 4', label: '4th Year' },
];

export default function TimetableManagement() {
  // Top 3 Selection Boxes: Year (1-4), Semester (1-8), Batch (A-C)
  const [year, setYear] = useState('Year 2');
  const [semester, setSemester] = useState(3);
  const [section, setSection] = useState('A');

  const [timetableImages, setTimetableImages] = useState([]);
  const [filterBySelection, setFilterBySelection] = useState(false);
  const [imgFile, setImgFile] = useState(null);
  const [imgPreview, setImgPreview] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [imgNotice, setImgNotice] = useState(null);
  const [viewingImage, setViewingImage] = useState(null);

  const loadImages = async () => {
    const { data } = await api.get('/timetable/images');
    setTimetableImages(data.images || []);
  };

  useEffect(() => {
    loadImages();
  }, []);

  const handleSelectImageFile = (e) => {
    const file = e.target.files?.[0];
    setImgNotice(null);
    if (!file) {
      setImgFile(null);
      setImgPreview('');
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/jpg'].includes(file.type)) {
      setImgNotice({ type: 'error', text: 'Only PNG, JPG, or JPEG images are allowed.' });
      return;
    }
    setImgFile(file);
    setImgPreview(URL.createObjectURL(file));
  };

  const handleUploadImage = async (e) => {
    e.preventDefault();
    if (!imgFile) {
      setImgNotice({ type: 'error', text: 'Please select a PNG, JPG, or JPEG timetable image first.' });
      return;
    }
    setUploadingImg(true);
    setImgNotice(null);
    try {
      const fd = new FormData();
      fd.append('file', imgFile);
      fd.append('semester', semester);
      fd.append('section', section);
      fd.append('academicYear', year);
      const { data } = await api.post('/timetable/images', fd);
      setImgNotice({ type: 'success', text: data.message });
      setImgFile(null);
      setImgPreview('');
      await loadImages();
    } catch (err) {
      setImgNotice({ type: 'error', text: err.response?.data?.error || 'Failed to upload timetable image' });
    } finally {
      setUploadingImg(false);
    }
  };

  const handleDeleteImage = async (img) => {
    if (!window.confirm(`Delete timetable for ${img.academic_year} • Sem ${img.semester} (Batch ${img.section})?`)) {
      return;
    }
    setDeletingId(img.id);
    setImgNotice(null);
    try {
      await api.delete(`/timetable/images/${img.id}`);
      if (viewingImage?.id === img.id) setViewingImage(null);
      await loadImages();
      setImgNotice({ type: 'success', text: `Deleted timetable for Sem ${img.semester} Batch ${img.section}.` });
    } catch (err) {
      setImgNotice({ type: 'error', text: err.response?.data?.error || 'Failed to delete timetable image.' });
    } finally {
      setDeletingId('');
    }
  };

  const visibleImages = filterBySelection
    ? timetableImages.filter(
        (img) =>
          Number(img.semester) === Number(semester) &&
          String(img.section).toUpperCase() === String(section).toUpperCase() &&
          String(img.academic_year) === String(year)
      )
    : timetableImages;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">Timetable Management</h1>
        <p className="text-xs text-gray-400 mt-0.5">Select Year, Semester &amp; Batch to upload, view, and manage class timetables</p>
      </div>

      {/* TOP: 3 Selection Boxes (Year, Sem, Batch) + Timetable Upload Option */}
      <form onSubmit={handleUploadImage} className="bg-white rounded-2xl border border-slate-100 p-4 sm:p-6 shadow-card space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-extrabold text-slateDark mb-1.5">
              Year <span className="text-rose-500">*</span>
            </label>
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-bold text-slateDark focus:border-brand focus:outline-none"
            >
              {YEARS.map((y) => (
                <option key={y.value} value={y.value}>{y.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-extrabold text-slateDark mb-1.5">
              Semester <span className="text-rose-500">*</span>
            </label>
            <select
              value={semester}
              onChange={(e) => setSemester(Number(e.target.value))}
              className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-bold text-slateDark focus:border-brand focus:outline-none"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={s}>Semester {s}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-extrabold text-slateDark mb-1.5">
              Batch / Section <span className="text-rose-500">*</span>
            </label>
            <select
              value={section}
              onChange={(e) => setSection(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-bold text-slateDark focus:border-brand focus:outline-none"
            >
              {['A', 'B', 'C'].map((sec) => (
                <option key={sec} value={sec}>Batch {sec} (Section {sec})</option>
              ))}
            </select>
          </div>
        </div>

        {/* Upload Timetable Image Section */}
        <div className="p-4 sm:p-5 rounded-2xl bg-appBg border border-slate-200/80 space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-brandSoft text-brand flex items-center justify-center shrink-0">
              <Upload className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-extrabold text-sm text-slateDark">Upload Timetable Image</h3>
              <p className="text-[11px] text-gray-500">
                Target: <strong>{year}</strong> &bull; <strong>Semester {semester}</strong> &bull; <strong>Batch {section}</strong> (PNG, JPG, JPEG)
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="file"
              accept=".png,.jpg,.jpeg,image/png,image/jpeg"
              onChange={handleSelectImageFile}
              className="w-full sm:flex-1 max-w-full min-w-0 text-xs file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:bg-brandSoft file:text-brand file:font-bold"
            />
            <button
              type="submit"
              disabled={uploadingImg}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab disabled:opacity-60 shrink-0 transition"
            >
              <Upload className="w-4 h-4" />
              {uploadingImg ? 'Uploading Timetable...' : 'Upload Timetable'}
            </button>
          </div>

          {imgPreview && (
            <div className="p-3 rounded-2xl bg-white border border-slate-200">
              <p className="text-[11px] font-bold text-gray-400 mb-2">Preview Before Upload:</p>
              <img src={imgPreview} alt="Timetable preview" loading="lazy" decoding="async" className="max-h-60 rounded-xl object-contain mx-auto" />
            </div>
          )}

          {imgNotice && (
            <div
              className={`p-3 rounded-xl text-xs font-bold ${
                imgNotice.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : imgNotice.type === 'error'
                  ? 'bg-rose-50 text-rose-600 border border-rose-200'
                  : 'bg-brandSoft text-brand border border-brand/20'
              }`}
            >
              {imgNotice.text}
            </div>
          )}
        </div>
      </form>

      {/* BOTTOM: Uploaded Timetables List Model with View & Delete Options */}
      <div className="bg-white rounded-2xl border border-slate-100 p-4 sm:p-6 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-brandSoft text-brand flex items-center justify-center shrink-0">
              <ImageIcon className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-extrabold text-base text-slateDark">Uploaded Timetables List</h2>
              <p className="text-xs text-gray-400">View or delete published timetable images by Year, Semester &amp; Batch</p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <button
              type="button"
              onClick={() => setFilterBySelection(false)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                !filterBySelection ? 'bg-slateDark text-white' : 'bg-appBg text-gray-500 hover:text-slateDark'
              }`}
            >
              All ({timetableImages.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterBySelection(true)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                filterBySelection ? 'bg-slateDark text-white' : 'bg-appBg text-gray-500 hover:text-slateDark'
              }`}
            >
              Selected ({year} &bull; S{semester}-{section})
            </button>
          </div>
        </div>

        {visibleImages.length === 0 ? (
          <div className="py-10 text-center bg-appBg rounded-2xl text-xs text-gray-400 font-medium">
            No timetable images uploaded {filterBySelection ? `for ${year} Semester ${semester} Batch ${section}` : 'yet'}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-appBg text-slateDark uppercase font-extrabold">
                <tr>
                  <th className="px-4 py-3 text-left rounded-l-xl">Timetable Preview</th>
                  <th className="px-4 py-3 text-left">Year</th>
                  <th className="px-4 py-3 text-left">Semester</th>
                  <th className="px-4 py-3 text-left">Batch / Section</th>
                  <th className="px-4 py-3 text-left">Uploaded</th>
                  <th className="px-4 py-3 text-right rounded-r-xl">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleImages.map((img) => (
                  <tr key={img.id} className="hover:bg-appBg/60 transition">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={getFileUrl(img.image_url)}
                          alt={`Sem ${img.semester} Batch ${img.section}`}
                          loading="lazy"
                          decoding="async"
                          className="w-16 h-11 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-extrabold text-slateDark truncate max-w-[200px]">{img.file_name}</p>
                          <p className="text-[11px] text-gray-400 uppercase">{img.storage_type || 'local'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-bold text-slateDark whitespace-nowrap">{img.academic_year}</td>
                    <td className="px-4 py-3 font-bold text-brand whitespace-nowrap">Semester {img.semester}</td>
                    <td className="px-4 py-3 font-bold text-slateDark whitespace-nowrap">Batch {img.section}</td>
                    <td className="px-4 py-3 text-gray-400 whitespace-nowrap">
                      {img.uploaded_by_name || 'Staff'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setViewingImage(img)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-brandSoft text-brand hover:bg-brand hover:text-white font-bold transition"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === img.id}
                          onClick={() => handleDeleteImage(img)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white font-bold transition disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> {deletingId === img.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* View Timetable Image Modal */}
      {viewingImage && (
        <div className="fixed inset-0 z-50 bg-slateDark/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl bg-white rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-base text-slateDark">
                  {viewingImage.academic_year} &bull; Semester {viewingImage.semester} &bull; Batch {viewingImage.section}
                </h3>
                <p className="text-xs text-gray-400">{viewingImage.file_name}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={getFileUrl(viewingImage.image_url)}
                  download={viewingImage.file_name}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brandSoft text-brand hover:bg-brand hover:text-white text-xs font-bold transition"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => handleDeleteImage(viewingImage)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white text-xs font-bold transition"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
                <button
                  type="button"
                  onClick={() => setViewingImage(null)}
                  className="p-2 rounded-full bg-appBg text-gray-500 hover:text-slateDark"
                  aria-label="Close timetable preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="rounded-2xl bg-appBg border border-slate-200 p-3 max-h-[75vh] overflow-auto flex items-center justify-center">
              <img
                src={getFileUrl(viewingImage.image_url)}
                alt={`Sem ${viewingImage.semester} Batch ${viewingImage.section}`}
                loading="lazy"
                decoding="async"
                className="max-w-full max-h-[68vh] object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
