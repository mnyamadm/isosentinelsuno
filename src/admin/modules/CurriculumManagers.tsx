import React, { useState } from 'react';
import { Edit, FolderTree, GraduationCap, Plus, Search, Trash2, FileText } from 'lucide-react';
import { useContent } from '../../context/ContentContext';
import { Category, Course, CourseStatus, DifficultyLevel, Lesson, slugify } from '../../types/lms';
import {
  deleteCategorySafe,
  deleteCourse,
  deleteLessonRecord,
  saveCategory,
  saveCourse,
} from '../../services/lmsService';
import { WordLikeNotesEditor } from '../../editor/WordLikeNotesEditor';
import { cn } from '../../lib/utils';

export const CategoriesManager = () => {
  const { categories } = useContent();
  const [editing, setEditing] = useState<Partial<Category> | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const openNew = () =>
    setEditing({ name: '', slug: '', description: '', icon: 'Shield', color: 'cyber-cyan', displayOrder: categories.length, status: 'active' });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name?.trim()) return;
    setSaving(true);
    setMsg(null);
    try {
      await saveCategory(
        {
          ...editing,
          slug: editing.slug?.trim() || slugify(editing.name),
        },
        !editing.id
      );
      setEditing(null);
      setMsg('Category saved.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to save category.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setMsg(null);
    try {
      await deleteCategorySafe(id);
      setMsg('Category removed.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to delete category.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
            <FolderTree className="w-5 h-5 text-cyber-cyan" /> Categories Manager
          </h2>
          <p className="text-xs text-gray-400">Organize curriculum pillars displayed across the academy.</p>
        </div>
        <button onClick={openNew} className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> New Category
        </button>
      </div>

      {msg && <div className="p-3 rounded-xl bg-cyber-cyan/10 border border-cyber-cyan/30 text-xs text-cyber-cyan">{msg}</div>}

      {editing && (
        <form onSubmit={handleSave} className="glass border border-cyber-cyan/30 rounded-2xl p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              required
              placeholder="Category Name"
              value={editing.name || ''}
              onChange={(e) => setEditing({ ...editing, name: e.target.value, slug: editing.id ? editing.slug : slugify(e.target.value) })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyber-cyan"
            />
            <input
              placeholder="Slug"
              value={editing.slug || ''}
              onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm font-mono text-gray-300 outline-none focus:border-cyber-cyan"
            />
            <select
              value={editing.status || 'active'}
              onChange={(e) => setEditing({ ...editing, status: e.target.value as 'active' | 'inactive' })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            >
              <option value="active" className="bg-cyber-bg">Active (Visible)</option>
              <option value="inactive" className="bg-cyber-bg">Inactive (Hidden)</option>
            </select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              placeholder="Icon Name (Shield, Network, Terminal, Cpu, Lock)"
              value={editing.icon || 'Shield'}
              onChange={(e) => setEditing({ ...editing, icon: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            />
            <select
              value={editing.color || 'cyber-cyan'}
              onChange={(e) => setEditing({ ...editing, color: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            >
              <option value="cyber-cyan" className="bg-cyber-bg">Cyber Cyan</option>
              <option value="cyber-pink" className="bg-cyber-bg">Cyber Pink</option>
              <option value="emerald-400" className="bg-cyber-bg">Emerald</option>
            </select>
            <input
              type="number"
              placeholder="Display Order"
              value={editing.displayOrder ?? 0}
              onChange={(e) => setEditing({ ...editing, displayOrder: Number(e.target.value) })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            />
          </div>
          <textarea
            rows={2}
            placeholder="Category Description"
            value={editing.description || ''}
            onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs text-gray-400">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black">
              {saving ? 'Saving...' : 'Save Category'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map((cat) => (
          <div key={cat.id} className="glass border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white/5 text-cyber-cyan">{cat.status}</span>
                <span className="text-[10px] font-mono text-gray-500">#{cat.displayOrder}</span>
              </div>
              <h3 className="text-base font-bold text-white">{cat.name}</h3>
              <p className="text-xs text-gray-400 mt-1 line-clamp-2">{cat.description}</p>
            </div>
            <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-white/5">
              <button onClick={() => setEditing(cat)} className="p-2 rounded-lg bg-white/5 hover:text-cyber-cyan">
                <Edit className="w-4 h-4" />
              </button>
              <button onClick={() => handleDelete(cat.id)} className="p-2 rounded-lg bg-white/5 hover:text-red-400">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const CoursesManager = () => {
  const { courses, categories } = useContent();
  const [editing, setEditing] = useState<Partial<Course> | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const openNew = () =>
    setEditing({
      title: '',
      slug: '',
      shortDescription: '',
      description: '',
      categoryIds: categories[0] ? [categories[0].id] : [],
      difficulty: 'Beginner',
      estimatedDuration: '4 Hours',
      language: 'English',
      displayOrder: courses.length,
      status: 'draft',
    });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.title?.trim()) return;
    setSaving(true);
    setMsg(null);
    try {
      await saveCourse(
        {
          ...editing,
          slug: editing.slug?.trim() || slugify(editing.title),
        },
        !editing.id
      );
      setEditing(null);
      setMsg('Course saved.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to save course.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-cyber-cyan" /> Courses Manager
          </h2>
          <p className="text-xs text-gray-400">Create multi-module security courses and map them to categories.</p>
        </div>
        <button onClick={openNew} className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> New Course
        </button>
      </div>

      {msg && <div className="p-3 rounded-xl bg-cyber-cyan/10 border border-cyber-cyan/30 text-xs text-cyber-cyan">{msg}</div>}

      {editing && (
        <form onSubmit={handleSave} className="glass border border-cyber-cyan/30 rounded-2xl p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              required
              placeholder="Course Title"
              value={editing.title || ''}
              onChange={(e) => setEditing({ ...editing, title: e.target.value, slug: editing.id ? editing.slug : slugify(e.target.value) })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyber-cyan"
            />
            <select
              value={editing.difficulty || 'Beginner'}
              onChange={(e) => setEditing({ ...editing, difficulty: e.target.value as DifficultyLevel })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            >
              <option value="Beginner" className="bg-cyber-bg">Beginner</option>
              <option value="Intermediate" className="bg-cyber-bg">Intermediate</option>
              <option value="Advanced" className="bg-cyber-bg">Advanced</option>
              <option value="Expert" className="bg-cyber-bg">Expert</option>
            </select>
            <select
              value={editing.status || 'draft'}
              onChange={(e) => setEditing({ ...editing, status: e.target.value as CourseStatus })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            >
              <option value="draft" className="bg-cyber-bg">Draft</option>
              <option value="published" className="bg-cyber-bg">Published</option>
              <option value="archived" className="bg-cyber-bg">Archived</option>
            </select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              placeholder="Short Description"
              value={editing.shortDescription || ''}
              onChange={(e) => setEditing({ ...editing, shortDescription: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            />
            <input
              placeholder="Estimated Duration (e.g., 6 Hours)"
              value={editing.estimatedDuration || '4 Hours'}
              onChange={(e) => setEditing({ ...editing, estimatedDuration: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            />
          </div>
          <textarea
            rows={3}
            placeholder="Full Course Syllabus Description"
            value={editing.description || ''}
            onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
          />
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => {
              const selected = (editing.categoryIds || []).includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    const prev = editing.categoryIds || [];
                    setEditing({
                      ...editing,
                      categoryIds: selected ? prev.filter((x) => x !== cat.id) : [...prev, cat.id],
                    });
                  }}
                  className={cn(
                    'px-3 py-1 rounded-full text-xs border transition',
                    selected ? 'bg-cyber-cyan text-cyber-bg border-cyber-cyan font-bold' : 'bg-white/5 border-white/10 text-gray-400'
                  )}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs text-gray-400">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black">
              {saving ? 'Saving...' : 'Save Course'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {courses.map((course) => (
          <div key={course.id} className="glass border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-cyber-cyan/10 text-cyber-cyan">
                  {course.status}
                </span>
                <span className="text-[10px] font-mono text-gray-500">{course.difficulty} • {course.estimatedDuration}</span>
              </div>
              <h3 className="text-base font-bold text-white">{course.title}</h3>
              <p className="text-xs text-gray-400 mt-1 line-clamp-2">{course.shortDescription || course.description}</p>
            </div>
            <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-white/5">
              <button onClick={() => setEditing(course)} className="p-2 rounded-lg bg-white/5 hover:text-cyber-cyan">
                <Edit className="w-4 h-4" />
              </button>
              <button onClick={() => deleteCourse(course.id)} className="p-2 rounded-lg bg-white/5 hover:text-red-400">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const LessonsManager = ({ onEditLesson }: { onEditLesson: (lesson: Lesson | null) => void }) => {
  const { rawLessons, categories } = useContent();
  const [search, setSearch] = useState('');

  const filtered = rawLessons.filter(
    (l) => l.title.toLowerCase().includes(search.toLowerCase()) || l.description.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
            <FileText className="w-5 h-5 text-cyber-cyan" /> Lessons &amp; Notes Registry
          </h2>
          <p className="text-xs text-gray-400">Draft, publish, edit, or delete structured security modules.</p>
        </div>
        <button
          onClick={() => onEditLesson(null)}
          className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Compose in Notes Studio
        </button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-gray-500 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search lessons..."
          className="w-full glass border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white outline-none focus:border-cyber-cyan"
        />
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="glass border border-white/10 rounded-2xl p-10 text-center text-xs text-gray-500">
            No lessons created yet. Open the Word-like Notes Studio to write your first module.
          </div>
        ) : (
          filtered.map((lesson) => {
            const catName = categories.find((c) => c.id === lesson.categoryId)?.name || lesson.categoryId;
            return (
              <div key={lesson.id} className="glass border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className={cn(
                        'text-[10px] font-mono uppercase px-2 py-0.5 rounded',
                        lesson.status === 'published' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-yellow-500/15 text-yellow-300'
                      )}
                    >
                      {lesson.status}
                    </span>
                    <span className="text-[10px] font-mono text-gray-400">{catName}</span>
                  </div>
                  <h4 className="text-sm font-bold text-white">{lesson.title}</h4>
                  <p className="text-xs text-gray-400 line-clamp-1">{lesson.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onEditLesson(lesson)}
                    className="px-3 py-1.5 rounded-lg bg-white/5 hover:text-cyber-cyan text-xs font-bold flex items-center gap-1"
                  >
                    <Edit className="w-3.5 h-3.5" /> Edit in Studio
                  </button>
                  <button
                    onClick={() => deleteLessonRecord(lesson.id)}
                    className="p-2 rounded-lg bg-white/5 hover:text-red-400"
                    title="Delete lesson"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export const NotesEditorWorkspace = ({
  lesson,
  onDone,
}: {
  lesson: Lesson | null;
  onDone: () => void;
}) => {
  const { categories, courses } = useContent();
  return <WordLikeNotesEditor lesson={lesson} categories={categories} courses={courses} onSaved={() => {}} onCancel={onDone} />;
};
