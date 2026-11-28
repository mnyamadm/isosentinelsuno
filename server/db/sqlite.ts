import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_ROOT = path.resolve(DATA_DIR, 'uploads');
const UPLOAD_SUBFOLDERS = ['cms-media', 'lesson-docs', 'course-assets', 'videos'] as const;

function resolveDbPath(): string {
  const configured = process.env.SQLITE_DB_PATH?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  return path.resolve(DATA_DIR, 'isosentinel.db');
}

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
for (const sub of UPLOAD_SUBFOLDERS) {
  fs.mkdirSync(path.resolve(UPLOADS_ROOT, sub), { recursive: true });
}

export const DB_PATH = resolveDbPath();
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export const DEFAULT_SITE_SETTINGS = {
  platformName: 'ISOSENTINEL',
  tagline: 'Cyber Security Academy',
  heroHeading: 'Master the Art of Cyber Security',
  heroSubheading:
    'Access premium learning resources, hands-on tutorials, and real-world scenarios. ISOSENTINEL is your gateway to becoming a professional security expert.',
  contactEmail: 'isosentinel@gmail.com',
  contactWhatsApp: '+255 626 425 950',
  headquarters: 'Arusha, Tanzania',
  marqueeText: 'Welcome To Cyber Security Platform • ISO-SENTINEL ACADEMY',
  maintenanceMode: false,
  allowStudentRegistration: true,
  defaultPassingScore: 70,
  certificateIssuerTitle: 'Director of Academy Intelligence',
};

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    fullName TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    passwordHash TEXT NOT NULL,
    photoURL TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'student',
    accountStatus TEXT NOT NULL DEFAULT 'active',
    bio TEXT NOT NULL DEFAULT '',
    adminNotes TEXT NOT NULL DEFAULT '',
    enrolledCourseIds TEXT NOT NULL DEFAULT '[]',
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    lastLoginAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admins (
    uid TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    fullName TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    status TEXT NOT NULL DEFAULT 'active',
    createdBy TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bootstrap_config (
    id TEXT PRIMARY KEY,
    initialized INTEGER NOT NULL DEFAULT 0,
    firstAdminUid TEXT,
    firstAdminEmail TEXT,
    lockedAt TEXT
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    icon TEXT NOT NULL DEFAULT 'Shield',
    imageUrl TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT 'cyber-cyan',
    displayOrder INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS courses (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    slug TEXT NOT NULL,
    shortDescription TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    categoryIds TEXT NOT NULL DEFAULT '[]',
    thumbnailUrl TEXT NOT NULL DEFAULT '',
    icon TEXT NOT NULL DEFAULT 'Shield',
    difficulty TEXT NOT NULL DEFAULT 'Beginner',
    instructorId TEXT NOT NULL DEFAULT '',
    instructorName TEXT NOT NULL DEFAULT '',
    learningObjectives TEXT NOT NULL DEFAULT '[]',
    prerequisites TEXT NOT NULL DEFAULT '[]',
    estimatedDuration TEXT NOT NULL DEFAULT '4 Hours',
    language TEXT NOT NULL DEFAULT 'English',
    displayOrder INTEGER NOT NULL DEFAULT 0,
    seoTitle TEXT NOT NULL DEFAULT '',
    seoDescription TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft',
    publishedAt TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS lessons (
    id TEXT PRIMARY KEY,
    courseId TEXT NOT NULL DEFAULT '',
    categoryId TEXT NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    slug TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    contentJSON TEXT NOT NULL DEFAULT '{}',
    sanitizedContentHTML TEXT NOT NULL DEFAULT '',
    attachments TEXT NOT NULL DEFAULT '[]',
    videoReferences TEXT NOT NULL DEFAULT '[]',
    learningObjectives TEXT NOT NULL DEFAULT '[]',
    lessonOrder INTEGER NOT NULL DEFAULT 0,
    estimatedDuration TEXT NOT NULL DEFAULT '25 mins',
    tags TEXT NOT NULL DEFAULT '[]',
    icon TEXT NOT NULL DEFAULT 'Terminal',
    status TEXT NOT NULL DEFAULT 'draft',
    authorId TEXT NOT NULL DEFAULT '',
    authorName TEXT NOT NULL DEFAULT '',
    publishedAt TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS videos (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    courseId TEXT NOT NULL DEFAULT '',
    categoryId TEXT NOT NULL DEFAULT '',
    videoUrl TEXT NOT NULL,
    storagePath TEXT NOT NULL DEFAULT '',
    thumbnailUrl TEXT NOT NULL DEFAULT '',
    duration TEXT NOT NULL DEFAULT '10:00',
    tags TEXT NOT NULL DEFAULT '[]',
    displayOrder INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft',
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS media (
    id TEXT PRIMARY KEY,
    fileName TEXT NOT NULL,
    originalName TEXT NOT NULL DEFAULT '',
    storagePath TEXT NOT NULL,
    downloadURL TEXT NOT NULL,
    mimeType TEXT NOT NULL,
    size INTEGER NOT NULL DEFAULT 0,
    folder TEXT NOT NULL DEFAULT 'cms-media',
    uploadedBy TEXT NOT NULL DEFAULT '',
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS assessments (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    courseId TEXT NOT NULL DEFAULT '',
    lessonId TEXT NOT NULL DEFAULT '',
    difficulty TEXT NOT NULL DEFAULT 'Intermediate',
    duration INTEGER NOT NULL DEFAULT 20,
    passingScore INTEGER NOT NULL DEFAULT 70,
    maximumAttempts INTEGER NOT NULL DEFAULT 5,
    status TEXT NOT NULL DEFAULT 'draft',
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS assessment_questions (
    id TEXT PRIMARY KEY,
    assessmentId TEXT NOT NULL,
    question TEXT NOT NULL,
    questionType TEXT NOT NULL DEFAULT 'multiple_choice',
    options TEXT NOT NULL DEFAULT '[]',
    correctAnswer TEXT NOT NULL DEFAULT '',
    explanation TEXT NOT NULL DEFAULT '',
    points INTEGER NOT NULL DEFAULT 1,
    difficulty TEXT NOT NULL DEFAULT 'Intermediate',
    sortOrder INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft',
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    FOREIGN KEY (assessmentId) REFERENCES assessments(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS assessment_attempts (
    id TEXT PRIMARY KEY,
    studentId TEXT NOT NULL,
    assessmentId TEXT NOT NULL,
    assessmentTitle TEXT NOT NULL DEFAULT '',
    submittedAnswers TEXT NOT NULL DEFAULT '{}',
    score INTEGER NOT NULL DEFAULT 0,
    percentage INTEGER NOT NULL DEFAULT 0,
    passed INTEGER NOT NULL DEFAULT 0,
    attemptNumber INTEGER NOT NULL DEFAULT 1,
    timeTaken INTEGER NOT NULL DEFAULT 0,
    submittedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS student_progress (
    id TEXT PRIMARY KEY,
    studentId TEXT NOT NULL,
    courseId TEXT NOT NULL DEFAULT '',
    completedLessonIds TEXT NOT NULL DEFAULT '[]',
    passedAssessmentIds TEXT NOT NULL DEFAULT '[]',
    lastAccessedAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS certificates (
    id TEXT PRIMARY KEY,
    certificateId TEXT NOT NULL UNIQUE,
    studentId TEXT NOT NULL,
    courseId TEXT NOT NULL DEFAULT '',
    assessmentId TEXT NOT NULL DEFAULT '',
    studentName TEXT NOT NULL,
    courseTitle TEXT NOT NULL,
    score INTEGER NOT NULL DEFAULT 0,
    issueDate TEXT NOT NULL,
    verificationStatus TEXT NOT NULL DEFAULT 'verified'
  );

  CREATE TABLE IF NOT EXISTS contact_messages (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT 'General Inquiry',
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'unread',
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    recipientId TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'info',
    read INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY,
    actorId TEXT NOT NULL,
    actorEmail TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL,
    resourceType TEXT NOT NULL,
    resourceId TEXT NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '',
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS site_settings (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );
`);

const existingSettings = db.prepare('SELECT id FROM site_settings WHERE id = ?').get('public');
if (!existingSettings) {
  db.prepare('INSERT INTO site_settings (id, data, updatedAt) VALUES (?, ?, ?)').run(
    'public',
    JSON.stringify(DEFAULT_SITE_SETTINGS),
    new Date().toISOString()
  );
}

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function resolveSafeUploadPath(relativeStoragePath: string): string | null {
  const normalized = relativeStoragePath.replace(/^\/+/, '');
  const candidate = path.resolve(UPLOADS_ROOT, normalized);
  if (!candidate.startsWith(UPLOADS_ROOT + path.sep)) {
    return null;
  }
  return candidate;
}
