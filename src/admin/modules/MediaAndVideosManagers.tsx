import React, { useRef, useState } from 'react';
import { Copy, Edit, FileSpreadsheet, Image as ImageIcon, Plus, Trash2, Upload, Video as VideoIcon } from 'lucide-react';
import { MediaItem, PublishStatus, StorageFolder, VideoItem, formatBytes } from '../../types/lms';
import { deleteMediaRecord, deleteVideo, saveVideo, uploadFileToStorage } from '../../services/lmsService';
import { useContent } from '../../context/ContentContext';
import { cn } from '../../lib/utils';

export const LibraryManager = ({
  mode,
  media,
  onReload,
}: {
  mode: 'documents' | 'media';
  media: MediaItem[];
  onReload: () => Promise<void>;
}) => {
  const folderFilter: StorageFolder = mode === 'documents' ? 'lesson-docs' : 'cms-media';
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const items =
    mode === 'documents'
      ? media.filter((m) => m.folder === 'lesson-docs')
      : media.filter((m) => m.folder !== 'lesson-docs');

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      setUploadPct(0);
      await uploadFileToStorage(file, folderFilter, setUploadPct);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadPct(null);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
            {mode === 'documents' ? <FileSpreadsheet className="w-5 h-5 text-cyber-cyan" /> : <ImageIcon className="w-5 h-5 text-cyber-cyan" />}
            {mode === 'documents' ? 'Lesson Documents Vault' : 'Media & Asset Library'}
          </h2>
          <p className="text-xs text-gray-400">
            {mode === 'documents'
              ? 'Upload PDFs, DOCX guides, lab manuals, and downloadable cheatsheets.'
              : 'Manage uploaded images, banners, thumbnails, and course assets.'}
          </p>
        </div>
        <button
          onClick={() => inputRef.current?.click()}
          className="px-4 py-2.5 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black flex items-center gap-1.5"
        >
          <Upload className="w-4 h-4" /> Upload {mode === 'documents' ? 'Document' : 'Image'}
        </button>
        <input ref={inputRef} type="file" className="hidden" onChange={handleUpload} />
      </div>

      {error && <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">{error}</div>}

      {uploadPct !== null && (
        <div className="glass border border-cyber-cyan/30 rounded-xl p-3">
          <div className="flex justify-between text-xs font-mono text-cyber-cyan mb-1">
            <span>Uploading to Local Server Storage...</span>
            <span>{uploadPct}%</span>
          </div>
          <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-cyber-cyan transition-all" style={{ width: `${uploadPct}%` }} />
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="glass border border-white/10 rounded-2xl p-10 text-center text-xs text-gray-500">
          No {mode === 'documents' ? 'lesson documents' : 'media files'} uploaded yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <div key={item.id} className="glass border border-white/10 rounded-2xl p-4 flex flex-col justify-between gap-3">
              {item.mimeType.startsWith('image/') && (
                <img src={item.downloadURL} alt={item.fileName} className="w-full h-36 object-cover rounded-xl border border-white/10" />
              )}
              <div>
                <div className="text-xs font-bold text-white truncate">{item.originalName || item.fileName}</div>
                <div className="text-[10px] font-mono text-gray-500 mt-0.5">
                  {item.folder} • {formatBytes(item.size)}
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-white/5">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(item.downloadURL);
                    setCopiedId(item.id);
                    setTimeout(() => setCopiedId(null), 1500);
                  }}
                  className="text-xs font-bold text-cyber-cyan flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> {copiedId === item.id ? 'Copied URL' : 'Copy URL'}
                </button>
                <button
                  onClick={async () => {
                    await deleteMediaRecord(item);
                    await onReload();
                  }}
                  className="p-1.5 rounded-lg bg-white/5 hover:text-red-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const VideosManager = () => {
  const { videos, categories, courses } = useContent();
  const [editing, setEditing] = useState<Partial<VideoItem> | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const videoFileRef = useRef<HTMLInputElement>(null);

  const openNew = () =>
    setEditing({
      title: '',
      description: '',
      categoryId: categories[0]?.id || '',
      courseId: '',
      videoUrl: '',
      thumbnailUrl: '',
      duration: '12:00',
      tags: [],
      displayOrder: videos.length,
      status: 'draft',
    });

  const handleVideoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setMsg(null);
    try {
      setUploadPct(0);
      const uploaded = await uploadFileToStorage(file, 'videos', setUploadPct);
      setEditing({ ...editing, videoUrl: uploaded.downloadURL, storagePath: uploaded.storagePath });
      setMsg('Video file uploaded to Local Server Storage.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Video upload failed.');
    } finally {
      setUploadPct(null);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.title?.trim() || !editing.videoUrl?.trim()) {
      setMsg('Title and Video URL are required.');
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      await saveVideo(editing, !editing.id);
      setEditing(null);
      setMsg('Video saved.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to save video.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
            <VideoIcon className="w-5 h-5 text-cyber-cyan" /> Tutorial Videos Manager
          </h2>
          <p className="text-xs text-gray-400">Host MP4/WebM files on the server or embed YouTube/Vimeo demonstrations.</p>
        </div>
        <button onClick={openNew} className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Add Tutorial Video
        </button>
      </div>

      {msg && <div className="p-3 rounded-xl bg-cyber-cyan/10 border border-cyber-cyan/30 text-xs text-cyber-cyan">{msg}</div>}

      {editing && (
        <form onSubmit={handleSave} className="glass border border-cyber-cyan/30 rounded-2xl p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              required
              placeholder="Video Title"
              value={editing.title || ''}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyber-cyan"
            />
            <select
              value={editing.categoryId || ''}
              onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            >
              <option value="">Select Category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id} className="bg-cyber-bg">{c.name}</option>
              ))}
            </select>
            <select
              value={editing.status || 'draft'}
              onChange={(e) => setEditing({ ...editing, status: e.target.value as PublishStatus })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            >
              <option value="draft" className="bg-cyber-bg">Draft</option>
              <option value="published" className="bg-cyber-bg">Published</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 flex gap-2">
              <input
                required
                placeholder="YouTube, Vimeo, or Uploaded MP4 URL (/uploads/...)"
                value={editing.videoUrl || ''}
                onChange={(e) => setEditing({ ...editing, videoUrl: e.target.value })}
                className="flex-grow bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
              />
              <button
                type="button"
                onClick={() => videoFileRef.current?.click()}
                className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-cyber-cyan hover:bg-white/10"
              >
                Upload MP4
              </button>
              <input ref={videoFileRef} type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" onChange={handleVideoFileUpload} />
            </div>
            <input
              placeholder="Duration (e.g., 14:30)"
              value={editing.duration || '12:00'}
              onChange={(e) => setEditing({ ...editing, duration: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            />
          </div>

          {uploadPct !== null && (
            <div className="text-xs font-mono text-cyber-cyan">Uploading video: {uploadPct}%</div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              placeholder="Thumbnail Image URL (Optional)"
              value={editing.thumbnailUrl || ''}
              onChange={(e) => setEditing({ ...editing, thumbnailUrl: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            />
            <select
              value={editing.courseId || ''}
              onChange={(e) => setEditing({ ...editing, courseId: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            >
              <option value="">Standalone Tutorial</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id} className="bg-cyber-bg">{c.title}</option>
              ))}
            </select>
          </div>

          <textarea
            rows={2}
            placeholder="Video description..."
            value={editing.description || ''}
            onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
          />

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs text-gray-400">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black">
              {saving ? 'Saving...' : 'Save Video'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {videos.map((v) => (
          <div key={v.id} className="glass border border-white/10 rounded-2xl p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className={cn('text-[10px] font-mono uppercase px-2 py-0.5 rounded', v.status === 'published' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-yellow-500/15 text-yellow-300')}>
                  {v.status}
                </span>
                <span className="text-[10px] font-mono text-gray-500">{v.duration}</span>
              </div>
              <h4 className="text-sm font-bold text-white">{v.title}</h4>
              <p className="text-xs text-gray-400 mt-1 line-clamp-2">{v.description}</p>
            </div>
            <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-white/5">
              <button onClick={() => setEditing(v)} className="p-2 rounded-lg bg-white/5 hover:text-cyber-cyan">
                <Edit className="w-4 h-4" />
              </button>
              <button onClick={() => deleteVideo(v.id)} className="p-2 rounded-lg bg-white/5 hover:text-red-400">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
