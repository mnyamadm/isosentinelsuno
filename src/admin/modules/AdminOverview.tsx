import React from 'react';
import {
  Activity,
  Award,
  BookOpen,
  FileText,
  FolderTree,
  GraduationCap,
  HelpCircle,
  MessageSquare,
  PlusCircle,
  Users,
  Video,
} from 'lucide-react';
import { useContent } from '../../context/ContentContext';
import {
  ActivityLog,
  CertificateRecord,
  ContactMessage,
  MediaItem,
  UserProfile,
} from '../../types/lms';
import { AdminSection } from '../AdminTypes';

interface OverviewProps {
  students: UserProfile[];
  certificates: CertificateRecord[];
  messages: ContactMessage[];
  media: MediaItem[];
  logs: ActivityLog[];
  onNavigate: (section: AdminSection) => void;
}

export const AdminOverview = ({
  students,
  certificates,
  messages,
  media,
  logs,
  onNavigate,
}: OverviewProps) => {
  const { categories, courses, rawLessons, videos, assessments } = useContent();

  const stats = [
    { label: 'Categories', value: categories.length, icon: FolderTree, section: 'categories' as AdminSection },
    { label: 'Courses', value: courses.length, icon: GraduationCap, section: 'courses' as AdminSection },
    { label: 'Notes & Lessons', value: rawLessons.length, icon: FileText, section: 'lessons' as AdminSection },
    { label: 'Videos', value: videos.length, icon: Video, section: 'videos' as AdminSection },
    { label: 'Assessments', value: assessments.length, icon: HelpCircle, section: 'assessments' as AdminSection },
    { label: 'Students', value: students.filter((u) => u.role === 'student').length, icon: Users, section: 'students' as AdminSection },
    { label: 'Certificates Issued', value: certificates.length, icon: Award, section: 'certificates' as AdminSection },
    { label: 'Unread Messages', value: messages.filter((m) => m.status === 'unread').length, icon: MessageSquare, section: 'messages' as AdminSection },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-white uppercase tracking-tight">Academy Command Overview</h1>
          <p className="text-xs text-gray-400 mt-1">
            Real-time telemetry across SQLite Database, Local Media Storage ({media.length} assets), and student certifications.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onNavigate('editor')}
            className="px-4 py-2.5 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black uppercase tracking-wider flex items-center gap-1.5"
          >
            <PlusCircle className="w-4 h-4" /> Write New Lesson Note
          </button>
          <button
            onClick={() => onNavigate('assessments')}
            className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-bold hover:border-cyber-cyan/40 flex items-center gap-1.5"
          >
            <BookOpen className="w-4 h-4 text-cyber-pink" /> Build Assessment
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <button
            key={s.label}
            onClick={() => onNavigate(s.section)}
            className="p-5 rounded-2xl glass border border-white/10 hover:border-cyber-cyan/40 text-left transition group"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="p-2.5 rounded-xl bg-cyber-cyan/10 text-cyber-cyan group-hover:scale-110 transition-transform">
                <s.icon className="w-5 h-5" />
              </div>
              <span className="text-2xl font-black font-mono text-white">{s.value}</span>
            </div>
            <div className="text-xs font-bold text-gray-400 uppercase tracking-wider">{s.label}</div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass border border-white/10 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyber-cyan" /> Recent Audit Trail
            </h3>
            <button onClick={() => onNavigate('logs')} className="text-xs text-cyber-cyan hover:underline">
              View All
            </button>
          </div>
          {logs.length === 0 ? (
            <p className="text-xs text-gray-500 py-6 text-center">No administrative events logged yet.</p>
          ) : (
            <div className="space-y-3">
              {logs.slice(0, 6).map((log) => (
                <div key={log.id} className="p-3 rounded-xl bg-white/5 border border-white/5 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-white">{log.action}</div>
                    <div className="text-[11px] text-gray-400 mt-0.5">{log.details}</div>
                  </div>
                  <span className="text-[10px] font-mono text-gray-500 shrink-0">
                    {log.createdAt ? new Date(log.createdAt).toLocaleDateString() : 'Live'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass border border-white/10 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-cyber-pink" /> Recent Contact Queue
            </h3>
            <button onClick={() => onNavigate('messages')} className="text-xs text-cyber-cyan hover:underline">
              Open Inbox
            </button>
          </div>
          {messages.length === 0 ? (
            <p className="text-xs text-gray-500 py-6 text-center">No inquiries received yet.</p>
          ) : (
            <div className="space-y-3">
              {messages.slice(0, 5).map((msg) => (
                <div key={msg.id} className="p-3 rounded-xl bg-white/5 border border-white/5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{msg.name}</span>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white/10 text-cyber-cyan">
                      {msg.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-gray-400 mt-1 line-clamp-1">{msg.subject}: {msg.message}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
