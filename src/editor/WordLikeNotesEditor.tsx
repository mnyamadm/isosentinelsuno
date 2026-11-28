import React, { useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import { TextStyle, Color } from '@tiptap/extension-text-style';
import LinkExtension from '@tiptap/extension-link';
import ImageExtension from '@tiptap/extension-image';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import Placeholder from '@tiptap/extension-placeholder';
import { CharacterCount } from '@tiptap/extension-character-count';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Code,
  Eye,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Loader2,
  Paperclip,
  Quote,
  Redo,
  Save,
  Send,
  Sparkles,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo,
} from 'lucide-react';
import { Category, Course, Lesson, LessonAttachment, PublishStatus, estimateReadingTime, formatBytes, slugify } from '../types/lms';
import { saveLesson, uploadFileToStorage } from '../services/lmsService';
import { NOTE_TEMPLATES } from './editorTemplates';
import { SafeRichContent } from './SafeRichContent';
import { cn } from '../lib/utils';

interface WordLikeNotesEditorProps {
  lesson?: Lesson | null;
  categories: Category[];
  courses: Course[];
  onSaved?: (saved: Lesson) => void;
  onCancel?: () => void;
}

const DRAFT_STORAGE_KEY = 'isosentinel_editor_autosave_v1';

export const WordLikeNotesEditor = ({
  lesson,
  categories,
  courses,
  onSaved,
  onCancel,
}: WordLikeNotesEditorProps) => {
  const [title, setTitle] = useState(lesson?.title || '');
  const [subtitle, setSubtitle] = useState(lesson?.subtitle || '');
  const [slug, setSlug] = useState(lesson?.slug || '');
  const [description, setDescription] = useState(lesson?.description || '');
  const [categoryId, setCategoryId] = useState(lesson?.categoryId || categories[0]?.id || '');
  const [courseId, setCourseId] = useState(lesson?.courseId || '');
  const [estimatedDuration, setEstimatedDuration] = useState(lesson?.estimatedDuration || '30 mins');
  const [lessonOrder, setLessonOrder] = useState<number>(lesson?.lessonOrder ?? 0);
  const [tagsInput, setTagsInput] = useState((lesson?.tags || []).join(', '));
  const [attachments, setAttachments] = useState<LessonAttachment[]>(lesson?.attachments || []);
  const [status, setStatus] = useState<PublishStatus>(lesson?.status || 'draft');

  const [previewMode, setPreviewMode] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [lastAutosave, setLastAutosave] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      LinkExtension.configure({ openOnClick: false, HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } }),
      ImageExtension.configure({ inline: false }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({ placeholder: 'Write or paste structured cybersecurity notes, code labs, and directives...' }),
      CharacterCount,
    ],
    content: lesson?.sanitizedContentHTML || '<h2>1. Module Introduction</h2><p>Start authoring your cybersecurity lesson notes here...</p>',
  });

  useEffect(() => {
    if (!lesson) return;
    setTitle(lesson.title || '');
    setSubtitle(lesson.subtitle || '');
    setSlug(lesson.slug || '');
    setDescription(lesson.description || '');
    setCategoryId(lesson.categoryId || categories[0]?.id || '');
    setCourseId(lesson.courseId || '');
    setEstimatedDuration(lesson.estimatedDuration || '30 mins');
    setLessonOrder(lesson.lessonOrder ?? 0);
    setTagsInput((lesson.tags || []).join(', '));
    setAttachments(lesson.attachments || []);
    setStatus(lesson.status || 'draft');
    if (editor && lesson.sanitizedContentHTML) {
      editor.commands.setContent(lesson.sanitizedContentHTML);
    }
  }, [lesson, categories, editor]);

  useEffect(() => {
    if (!editor || lesson) return;
    const interval = setInterval(() => {
      const html = editor.getHTML();
      if (!title.trim() && html.length < 30) return;
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({ title, subtitle, categoryId, courseId, description, html, savedAt: new Date().toISOString() })
      );
      setLastAutosave(new Date().toLocaleTimeString());
    }, 15000);
    return () => clearInterval(interval);
  }, [editor, lesson, title, subtitle, categoryId, courseId, description]);

  const wordCount = editor?.storage.characterCount?.words?.() || 0;
  const charCount = editor?.storage.characterCount?.characters?.() || 0;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editor) return;
    setFeedback(null);
    try {
      setUploadPct(0);
      const uploaded = await uploadFileToStorage(file, 'cms-media', (pct) => setUploadPct(pct));
      editor.chain().focus().setImage({ src: uploaded.downloadURL, alt: file.name }).run();
      setFeedback({ type: 'ok', text: `Image "${file.name}" uploaded and embedded.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Image upload failed.' });
    } finally {
      setUploadPct(null);
      e.target.value = '';
    }
  };

  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    try {
      setUploadPct(0);
      const uploaded = await uploadFileToStorage(file, 'lesson-docs', (pct) => setUploadPct(pct));
      const newAttachment: LessonAttachment = {
        id: uploaded.id,
        name: file.name,
        url: uploaded.downloadURL,
        storagePath: uploaded.storagePath,
        mimeType: uploaded.mimeType,
        size: uploaded.size,
      };
      setAttachments((prev) => [...prev, newAttachment]);
      setFeedback({ type: 'ok', text: `Document "${file.name}" attached to lesson.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Document upload failed.' });
    } finally {
      setUploadPct(null);
      e.target.value = '';
    }
  };

  const applyLink = () => {
    if (!editor) return;
    if (!linkUrl.trim()) {
      editor.chain().focus().unsetLink().run();
      setShowLinkInput(false);
      return;
    }
    const normalized = /^https?:\/\//i.test(linkUrl.trim()) ? linkUrl.trim() : `https://${linkUrl.trim()}`;
    editor.chain().focus().extendMarkRange('link').setLink({ href: normalized }).run();
    setLinkUrl('');
    setShowLinkInput(false);
  };

  const handleSave = async (targetStatus: PublishStatus) => {
    if (!editor) return;
    if (!title.trim()) {
      setFeedback({ type: 'err', text: 'Lesson title is required before saving.' });
      return;
    }
    if (!categoryId) {
      setFeedback({ type: 'err', text: 'Please select a category (create one in Categories first if empty).' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const html = editor.getHTML();
      const json = editor.getJSON() as Record<string, unknown>;
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const saved = await saveLesson(
        {
          id: lesson?.id,
          title: title.trim(),
          subtitle: subtitle.trim(),
          slug: slug.trim() || slugify(title),
          description: description.trim() || subtitle.trim() || `${title.trim()} curriculum module.`,
          categoryId,
          courseId: courseId || '',
          estimatedDuration,
          lessonOrder: Number(lessonOrder) || 0,
          tags,
          attachments,
          contentJSON: json,
          sanitizedContentHTML: html,
          status: targetStatus,
        },
        !lesson?.id
      );

      setStatus(targetStatus);
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      setFeedback({
        type: 'ok',
        text: targetStatus === 'published' ? 'Lesson published live to the academy!' : 'Lesson draft saved to SQLite database.',
      });
      onSaved?.(saved);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save lesson.' });
    } finally {
      setSaving(false);
    }
  };

  if (!editor) return null;

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 glass border border-white/10 rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-cyber-cyan/10 text-cyber-cyan border border-cyber-cyan/20">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">
              {lesson ? `Editing: ${lesson.title}` : 'Word-Style Cyber Notes Studio'}
            </h2>
            <p className="text-xs text-gray-400 font-mono">
              {wordCount} words • {charCount} chars • {estimateReadingTime(editor.getText())}
              {lastAutosave ? ` • Local backup ${lastAutosave}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTemplates(!showTemplates)}
            className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-gray-200 hover:border-cyber-cyan/40 flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4 text-cyber-pink" /> Templates (10)
          </button>

          <button
            type="button"
            onClick={() => setPreviewMode(!previewMode)}
            className={cn(
              'px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition',
              previewMode
                ? 'bg-cyber-cyan text-cyber-bg border-cyber-cyan'
                : 'bg-white/5 border-white/10 text-gray-200 hover:border-white/30'
            )}
          >
            <Eye className="w-4 h-4" /> {previewMode ? 'Back to Editor' : 'Student Preview'}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('draft')}
            className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-white hover:bg-white/10 flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-4 h-4 text-yellow-400" /> Save Draft
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('published')}
            className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black hover:shadow-[0_0_20px_rgba(0,242,255,0.4)] flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {status === 'published' ? 'Update Published' : 'Publish Live'}
          </button>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-2 rounded-xl text-xs text-gray-400 hover:text-white"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* Templates Drawer */}
      {showTemplates && (
        <div className="glass border border-cyber-cyan/30 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Insert Structured Lesson Template</h3>
            <button onClick={() => setShowTemplates(false)} className="text-xs text-gray-400 hover:text-white">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {NOTE_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  editor.commands.setContent(tpl.html);
                  if (!title.trim()) setTitle(tpl.name);
                  setShowTemplates(false);
                }}
                className="p-3 rounded-xl bg-white/5 border border-white/10 hover:border-cyber-cyan/50 text-left transition"
              >
                <span className="text-[10px] font-mono text-cyber-cyan uppercase">{tpl.category}</span>
                <div className="text-xs font-bold text-white mt-1 line-clamp-1">{tpl.name}</div>
                <p className="text-[11px] text-gray-400 mt-1 line-clamp-2">{tpl.description}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={cn(
            'p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between',
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          )}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-[10px] uppercase opacity-70 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {uploadPct !== null && (
        <div className="glass border border-cyber-cyan/30 rounded-xl p-3">
          <div className="flex justify-between text-xs font-mono text-cyber-cyan mb-1">
            <span>Uploading asset to Firebase Storage...</span>
            <span>{uploadPct}%</span>
          </div>
          <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-cyber-cyan transition-all" style={{ width: `${uploadPct}%` }} />
          </div>
        </div>
      )}

      {/* Document Metadata Bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 glass border border-white/10 rounded-2xl p-5">
        <div className="md:col-span-2">
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Lesson Title *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!lesson) setSlug(slugify(e.target.value));
            }}
            placeholder="e.g., Network Packet Forensics with Wireshark"
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-cyber-cyan outline-none"
          />
        </div>

        <div>
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Category *</label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-cyber-cyan outline-none"
          >
            <option value="">Select Category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id} className="bg-cyber-bg">
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Course (Optional)</label>
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-cyber-cyan outline-none"
          >
            <option value="">Standalone Note</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id} className="bg-cyber-bg">
                {c.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Subtitle</label>
          <input
            type="text"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Brief subtitle"
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:border-cyber-cyan outline-none"
          />
        </div>

        <div>
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Slug</label>
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="auto-generated-slug"
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs font-mono text-gray-300 focus:border-cyber-cyan outline-none"
          />
        </div>

        <div>
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Duration &amp; Order</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={estimatedDuration}
              onChange={(e) => setEstimatedDuration(e.target.value)}
              placeholder="30 mins"
              className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:border-cyber-cyan outline-none"
            />
            <input
              type="number"
              value={lessonOrder}
              onChange={(e) => setLessonOrder(Number(e.target.value))}
              className="w-20 bg-black/40 border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white focus:border-cyber-cyan outline-none"
              title="Display Order"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Tags (comma separated)</label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="Networking, Forensics, Lab"
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:border-cyber-cyan outline-none"
          />
        </div>

        <div className="md:col-span-2 lg:col-span-4">
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1">Summary Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short summary shown on the Notes & Curriculum cards..."
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:border-cyber-cyan outline-none"
          />
        </div>
      </div>

      {/* Word Formatting Ribbon + Document Page */}
      {previewMode ? (
        <div className="glass border border-white/10 rounded-3xl p-8 md:p-12">
          <div className="mb-8 pb-6 border-b border-white/10">
            <span className="px-3 py-1 rounded-full bg-cyber-cyan/10 text-cyber-cyan text-[10px] font-mono uppercase">
              Student View Preview ({status})
            </span>
            <h1 className="text-3xl md:text-5xl font-black text-white mt-4">{title || 'Untitled Lesson'}</h1>
            {subtitle && <p className="text-gray-400 mt-2">{subtitle}</p>}
          </div>
          <SafeRichContent html={editor.getHTML()} />
        </div>
      ) : (
        <div className="glass border border-white/10 rounded-3xl overflow-hidden">
          {/* Ribbon */}
          <div className="sticky top-0 z-20 bg-[#0b1220]/95 backdrop-blur-md border-b border-white/10 p-2.5 flex flex-wrap items-center gap-1">
            <ToolbarBtn title="Undo" onClick={() => editor.chain().focus().undo().run()} active={false}>
              <Undo className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn title="Redo" onClick={() => editor.chain().focus().redo().run()} active={false}>
              <Redo className="w-4 h-4" />
            </ToolbarBtn>
            <Divider />
            <ToolbarBtn
              title="Heading 1"
              onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
              active={editor.isActive('heading', { level: 1 })}
            >
              <Heading1 className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Heading 2"
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              active={editor.isActive('heading', { level: 2 })}
            >
              <Heading2 className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Heading 3"
              onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
              active={editor.isActive('heading', { level: 3 })}
            >
              <Heading3 className="w-4 h-4" />
            </ToolbarBtn>
            <Divider />
            <ToolbarBtn title="Bold" onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')}>
              <Bold className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn title="Italic" onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')}>
              <Italic className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn title="Underline" onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive('underline')}>
              <UnderlineIcon className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn title="Strikethrough" onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive('strike')}>
              <Strikethrough className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Highlight"
              onClick={() => editor.chain().focus().toggleHighlight({ color: '#0e7490' }).run()}
              active={editor.isActive('highlight')}
            >
              <Highlighter className="w-4 h-4" />
            </ToolbarBtn>
            <input
              type="color"
              title="Text Color"
              onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
              className="w-7 h-7 rounded cursor-pointer bg-transparent border border-white/10"
              defaultValue="#e2e8f0"
            />
            <Divider />
            <ToolbarBtn
              title="Align Left"
              onClick={() => editor.chain().focus().setTextAlign('left').run()}
              active={editor.isActive({ textAlign: 'left' })}
            >
              <AlignLeft className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Align Center"
              onClick={() => editor.chain().focus().setTextAlign('center').run()}
              active={editor.isActive({ textAlign: 'center' })}
            >
              <AlignCenter className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Align Right"
              onClick={() => editor.chain().focus().setTextAlign('right').run()}
              active={editor.isActive({ textAlign: 'right' })}
            >
              <AlignRight className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Justify"
              onClick={() => editor.chain().focus().setTextAlign('justify').run()}
              active={editor.isActive({ textAlign: 'justify' })}
            >
              <AlignJustify className="w-4 h-4" />
            </ToolbarBtn>
            <Divider />
            <ToolbarBtn
              title="Bullet List"
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              active={editor.isActive('bulletList')}
            >
              <List className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Numbered List"
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
              active={editor.isActive('orderedList')}
            >
              <ListOrdered className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Callout Blockquote"
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
              active={editor.isActive('blockquote')}
            >
              <Quote className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Code Block"
              onClick={() => editor.chain().focus().toggleCodeBlock().run()}
              active={editor.isActive('codeBlock')}
            >
              <Code className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Insert Table"
              onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
              active={editor.isActive('table')}
            >
              <TableIcon className="w-4 h-4" />
            </ToolbarBtn>
            <Divider />
            <ToolbarBtn title="Insert Link" onClick={() => setShowLinkInput(!showLinkInput)} active={editor.isActive('link')}>
              <LinkIcon className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn title="Upload & Insert Image" onClick={() => imageInputRef.current?.click()} active={false}>
              <ImageIcon className="w-4 h-4 text-cyber-cyan" />
            </ToolbarBtn>
            <ToolbarBtn title="Attach Lesson Document" onClick={() => docInputRef.current?.click()} active={false}>
              <Paperclip className="w-4 h-4 text-cyber-pink" />
            </ToolbarBtn>

            <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={handleImageUpload} />
            <input ref={docInputRef} type="file" className="hidden" onChange={handleAttachmentUpload} />
          </div>

          {showLinkInput && (
            <div className="bg-black/60 border-b border-white/10 p-3 flex items-center gap-2">
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://owasp.org/..."
                className="flex-grow bg-black/50 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-cyber-cyan"
              />
              <button
                type="button"
                onClick={applyLink}
                className="px-3 py-1.5 rounded-lg bg-cyber-cyan text-cyber-bg text-xs font-bold flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" /> Apply
              </button>
            </div>
          )}

          {/* Paper Page Surface */}
          <div className="p-6 md:p-10 bg-[#050b16]">
            <div className="max-w-4xl mx-auto bg-[#0b1324] border border-white/10 rounded-2xl shadow-2xl p-8 md:p-12 tiptap-word-canvas">
              <EditorContent editor={editor} />
            </div>
          </div>
        </div>
      )}

      {/* Attached Lesson Documents */}
      <div className="glass border border-white/10 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-xs font-bold uppercase tracking-widest text-gray-300">
            Lesson Attachments &amp; Lab Sheets ({attachments.length})
          </h4>
          <button
            type="button"
            onClick={() => docInputRef.current?.click()}
            className="text-xs font-bold text-cyber-cyan hover:underline flex items-center gap-1"
          >
            <Paperclip className="w-3.5 h-3.5" /> Upload PDF / DOCX / Lab File
          </button>
        </div>
        {attachments.length === 0 ? (
          <p className="text-xs text-gray-500">No downloadable attachments linked to this lesson yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {attachments.map((att) => (
              <div key={att.id} className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="min-w-0">
                  <a href={att.url} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-white hover:text-cyber-cyan truncate block">
                    {att.name}
                  </a>
                  <span className="text-[10px] font-mono text-gray-500">{formatBytes(att.size)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                  className="p-1.5 text-gray-400 hover:text-red-400"
                  title="Remove attachment"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

function ToolbarBtn({
  children,
  onClick,
  active,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  active: boolean;
  title: string;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={cn(
        'p-2 rounded-lg transition text-gray-300 hover:bg-white/10 hover:text-white',
        active && 'bg-cyber-cyan/20 text-cyber-cyan border border-cyber-cyan/30'
      )}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <div className="w-px h-5 bg-white/10 mx-1" />;
}
