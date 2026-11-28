export type AdminSection =
  | 'overview'
  | 'categories'
  | 'courses'
  | 'lessons'
  | 'editor'
  | 'documents'
  | 'media'
  | 'videos'
  | 'assessments'
  | 'students'
  | 'progress'
  | 'certificates'
  | 'messages'
  | 'notifications'
  | 'logs'
  | 'site-settings'
  | 'admin-settings'
  | 'logout';

export interface AdminNavItem {
  id: AdminSection;
  label: string;
  group: string;
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { id: 'overview', label: 'Dashboard Overview', group: 'Command' },
  { id: 'categories', label: 'Categories', group: 'Curriculum' },
  { id: 'courses', label: 'Courses', group: 'Curriculum' },
  { id: 'lessons', label: 'Lessons / Notes', group: 'Curriculum' },
  { id: 'editor', label: 'Notes Studio (Editor)', group: 'Curriculum' },
  { id: 'documents', label: 'Lesson Documents', group: 'Assets' },
  { id: 'media', label: 'Media Library', group: 'Assets' },
  { id: 'videos', label: 'Tutorial Videos', group: 'Assets' },
  { id: 'assessments', label: 'Quizzes & Exams', group: 'Assessment' },
  { id: 'students', label: 'Students', group: 'Assessment' },
  { id: 'progress', label: 'Student Progress', group: 'Assessment' },
  { id: 'certificates', label: 'Certificates', group: 'Assessment' },
  { id: 'messages', label: 'Contact Messages', group: 'Operations' },
  { id: 'notifications', label: 'Notifications', group: 'Operations' },
  { id: 'logs', label: 'Activity Logs', group: 'Operations' },
  { id: 'site-settings', label: 'Website Settings', group: 'System' },
  { id: 'admin-settings', label: 'Admin Roles & Setup', group: 'System' },
  { id: 'logout', label: 'Sign Out', group: 'System' },
];
