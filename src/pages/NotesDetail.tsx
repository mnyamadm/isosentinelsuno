import React, { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import Prism from 'prismjs';
import 'prismjs/themes/prism-tomorrow.css';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Share2,
  Printer,
  Info,
  Check,
  Copy,
  Facebook,
  Send,
  MessageCircle,
  Paperclip,
} from 'lucide-react';
import { triggerCyberCelebration } from '@/src/lib/celebration';
import { markNoteComplete } from '@/src/lib/progress';
import { useContent } from '@/src/context/ContentContext';
import { useAuth } from '@/src/context/AuthContext';
import { Assessment } from '@/src/components/Assessment';
import { SafeRichContent } from '@/src/editor/SafeRichContent';
import { formatBytes } from '@/src/types/lms';

export const NotesDetail = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const { lessons, rawLessons, assessments } = useContent();
  const topic = lessons.find((t) => t.id === id);
  const rawLesson = rawLessons.find((l) => l.id === id);
  const linkedAssessment = assessments.find((a) => a.status === 'published' && a.lessonId === id);

  const [showShare, setShowShare] = useState(false);
  const [copied, setCopied] = useState(false);

  const headings = useMemo(() => {
    const html = rawLesson?.sanitizedContentHTML || topic?.content || '';
    if (!html) return ['Overview', 'Core Concepts', 'Summary'];
    const matches = Array.from(html.matchAll(/<h[1-3][^>]*>(.*?)<\/h[1-3]>/gi)).map((m) =>
      m[1].replace(/<[^>]+>/g, '').trim()
    );
    return matches.length > 0 ? matches.slice(0, 8) : ['Overview', 'Core Concepts', 'Summary'];
  }, [rawLesson, topic]);

  const currentIdx = lessons.findIndex((l) => l.id === id);
  const prevLesson = currentIdx > 0 ? lessons[currentIdx - 1] : null;
  const nextLesson = currentIdx >= 0 && currentIdx < lessons.length - 1 ? lessons[currentIdx + 1] : null;

  useEffect(() => {
    Prism.highlightAll();
    let cleanup: (() => void) | undefined;
    if (topic) {
      cleanup = triggerCyberCelebration();
      void markNoteComplete(topic.id, user?.uid);
    }
    return () => cleanup?.();
  }, [topic, user?.uid]);

  if (!topic) {
    return (
      <div className="pt-32 pb-20 container mx-auto px-6 text-center min-h-[70vh] flex flex-col items-center justify-center">
        <h1 className="text-2xl font-bold text-white mb-2">Lesson Not Found</h1>
        <p className="text-sm text-gray-400 mb-6">This module may still be a draft or has been removed.</p>
        <Link to="/notes" className="px-6 py-3 rounded-xl bg-cyber-cyan text-cyber-bg font-bold text-xs uppercase tracking-widest">
          Back to Notes
        </Link>
      </div>
    );
  }

  const handlePrint = () => window.print();

  const copyToClipboard = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const shareLinks = {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${topic.title} - ISOSENTINEL: ${window.location.href}`)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(window.location.href)}&text=${encodeURIComponent(topic.title)}`,
  };

  const formatDate = (dateString?: string) => {
    const date = dateString ? new Date(dateString) : new Date();
    return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  };

  return (
    <div className="pt-32 pb-20 container mx-auto px-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Sidebar / Outline */}
        <aside className="lg:col-span-3 hidden lg:block sticky top-32 h-fit no-print">
          <div className="glass rounded-xl p-6 border-white/10">
            <h4 className="text-xs font-bold text-cyber-cyan uppercase tracking-widest mb-6">Module Outline</h4>
            <nav className="space-y-3">
              {headings.map((item, idx) => (
                <div key={idx} className="text-sm text-gray-400 hover:text-white transition-colors truncate">
                  {item}
                </div>
              ))}
            </nav>
            <div className="mt-8 pt-8 border-t border-white/5">
              <button
                onClick={handlePrint}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-cyber-cyan/10 border border-cyber-cyan/20 rounded-lg text-xs font-bold text-cyber-cyan hover:bg-cyber-cyan hover:text-cyber-bg transition-all duration-300"
              >
                <Download className="w-4 h-4" /> Print as PDF
              </button>
            </div>
          </div>
        </aside>

        {/* Content Area */}
        <main className="lg:col-span-9 print:col-span-12">
          <Link to="/notes" className="inline-flex items-center gap-2 text-gray-400 hover:text-cyber-cyan transition-colors mb-8 text-sm group no-print">
            <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" /> Back to Notes
          </Link>

          <header className="mb-12">
            <div className="flex flex-wrap items-center gap-4 mb-6 no-print">
              <span className="px-4 py-1.5 rounded-full bg-cyber-pink/20 text-cyber-pink text-[10px] font-black uppercase tracking-[0.2em] border border-cyber-pink/30">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-cyber-pink animate-pulse mr-2" />
                Module Active
              </span>
              <span className="px-4 py-1.5 rounded-full bg-white/5 text-gray-400 text-[10px] font-black uppercase tracking-[0.2em] border border-white/10">
                Estimated Time: {rawLesson?.estimatedDuration || '30 mins'}
              </span>
            </div>
            <h1 className="text-4xl md:text-5xl font-black mb-4 print:text-5xl text-white uppercase tracking-tight">
              {topic.title}
            </h1>
            {rawLesson?.subtitle && <p className="text-gray-400 text-lg mb-6">{rawLesson.subtitle}</p>}
            <div className="flex items-center justify-between pb-8 border-b border-white/5 print:mb-12">
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <Info className="w-4 h-4" /> Last updated: {formatDate(topic.lastUpdated)}
              </div>
              <div className="flex gap-4 relative no-print">
                <div className="relative">
                  <button
                    onClick={() => setShowShare(!showShare)}
                    className="p-3 rounded-lg bg-white/5 border border-white/10 text-gray-400 hover:text-cyber-cyan hover:border-cyber-cyan/30 transition-all flex items-center gap-2 group"
                  >
                    <Share2 className="w-5 h-5" />
                    <span className="hidden sm:inline text-xs font-bold">SHARE</span>
                  </button>

                  <AnimatePresence>
                    {showShare && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setShowShare(false)} />
                        <motion.div
                          initial={{ opacity: 0, y: 10, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 10, scale: 0.95 }}
                          className="absolute right-0 top-full mt-2 w-56 glass border-white/10 rounded-xl overflow-hidden shadow-2xl z-50 p-2"
                        >
                          <a href={shareLinks.whatsapp} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-white/5 text-sm text-gray-300 hover:text-white transition-all">
                            <MessageCircle className="w-4 h-4 text-[#25D366]" /> WhatsApp
                          </a>
                          <a href={shareLinks.facebook} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-white/5 text-sm text-gray-300 hover:text-white transition-all">
                            <Facebook className="w-4 h-4 text-[#1877F2]" /> Facebook
                          </a>
                          <a href={shareLinks.telegram} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-white/5 text-sm text-gray-300 hover:text-white transition-all">
                            <Send className="w-4 h-4 text-[#0088cc]" /> Telegram
                          </a>
                          <button onClick={copyToClipboard} className="w-full flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-white/5 text-sm text-gray-300 hover:text-white transition-all">
                            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-cyber-cyan" />}
                            {copied ? 'Copied Link' : 'Copy Link'}
                          </button>
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>
                </div>

                <button
                  onClick={handlePrint}
                  className="p-3 rounded-lg bg-white/5 border border-white/10 text-gray-400 hover:text-cyber-cyan hover:border-cyber-cyan/30 transition-all"
                  title="Print as PDF"
                >
                  <Printer className="w-5 h-5" />
                </button>
              </div>
            </div>
          </header>

          {/* Safe Rich Content Renderer */}
          <article className="mb-12">
            <SafeRichContent html={rawLesson?.sanitizedContentHTML || topic.content} />
          </article>

          {/* Attached Lesson Documents */}
          {rawLesson?.attachments && rawLesson.attachments.length > 0 && (
            <div className="mb-12 glass border border-white/10 rounded-2xl p-6 no-print">
              <h4 className="text-xs font-bold uppercase tracking-widest text-cyber-cyan mb-4 flex items-center gap-2">
                <Paperclip className="w-4 h-4" /> Downloadable Lesson Materials
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {rawLesson.attachments.map((att) => (
                  <a
                    key={att.id}
                    href={att.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/10 hover:border-cyber-cyan/40 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{att.name}</div>
                      <div className="text-[10px] font-mono text-gray-500">{formatBytes(att.size)}</div>
                    </div>
                    <Download className="w-4 h-4 text-cyber-cyan shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Knowledge Assessment Section */}
          {linkedAssessment && (
            <Assessment
              assessmentId={linkedAssessment.id}
              topicTitle={topic.title}
              lessonId={topic.id}
            />
          )}

          {/* Tags Section */}
          <div className="mb-20 mt-12">
            <h4 className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-6">Subject Meta Tags</h4>
            <div className="flex flex-wrap gap-3">
              {(topic.tags && topic.tags.length > 0 ? topic.tags : ['CyberSecurity', 'ISOSENTINEL']).map((tag) => (
                <span
                  key={tag}
                  className="px-4 py-2 rounded-full glass border-white/10 text-xs font-medium text-gray-400"
                >
                  #{tag}
                </span>
              ))}
            </div>
          </div>

          {/* Navigation Footer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-white/10 pt-12 no-print">
            {prevLesson ? (
              <Link to={`/notes/${prevLesson.id}`} className="p-6 rounded-2xl glass border-white/10 hover:border-cyber-cyan/30 transition-all flex items-center justify-between group">
                <div>
                  <div className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">Previous Lesson</div>
                  <div className="font-bold group-hover:text-cyber-cyan transition-colors">{prevLesson.title}</div>
                </div>
                <ChevronLeft className="w-5 h-5 text-gray-600 group-hover:-translate-x-1 transition-transform" />
              </Link>
            ) : (
              <div className="p-6 rounded-2xl glass border-white/5 opacity-50">
                <div className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">Previous Lesson</div>
                <div className="font-bold text-gray-500">Start of Track</div>
              </div>
            )}

            {nextLesson ? (
              <Link to={`/notes/${nextLesson.id}`} className="p-6 rounded-2xl glass border-white/10 hover:border-cyber-cyan/30 transition-all flex items-center justify-between group text-right">
                <ChevronRight className="w-5 h-5 text-gray-600 group-hover:translate-x-1 transition-transform" />
                <div>
                  <div className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">Next Lesson</div>
                  <div className="font-bold group-hover:text-cyber-cyan transition-colors">{nextLesson.title}</div>
                </div>
              </Link>
            ) : (
              <Link to="/quizzes" className="p-6 rounded-2xl glass border-white/10 hover:border-cyber-cyan/30 transition-all flex items-center justify-between group text-right">
                <ChevronRight className="w-5 h-5 text-gray-600 group-hover:translate-x-1 transition-transform" />
                <div>
                  <div className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">Continue</div>
                  <div className="font-bold group-hover:text-cyber-cyan transition-colors">Explore Practice Labs</div>
                </div>
              </Link>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
