import express, { Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import {
  AuthedRequest,
  clearSessionCookie,
  createSessionToken,
  hashPassword,
  optionalAuth,
  rateLimit,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  verifyPassword,
} from '../middleware/auth.js';
import {
  DATA_DIR,
  DEFAULT_SITE_SETTINGS,
  UPLOADS_ROOT,
  db,
  resolveSafeUploadPath,
  safeJsonParse,
} from '../db/sqlite.js';
import {
  cleanString,
  cleanStringArray,
  isSafeHttpUrl,
  isValidEmail,
  isValidId,
  sanitizeHtmlBasic,
  slugifyServer,
} from '../validators/lmsValidators.js';

export const apiRouter = express.Router();

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 150 * 1024 * 1024 },
});

const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const ALLOWED_DOC_MIME = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/zip',
]);
const ALLOWED_VIDEO_MIME = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg']);

function genId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function writeAuditLog(
  actorId: string,
  actorEmail: string,
  action: string,
  resourceType: string,
  resourceId: string,
  details: string
) {
  try {
    db.prepare(
      `INSERT INTO activity_logs (id, actorId, actorEmail, action, resourceType, resourceId, details, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      genId('log'),
      actorId,
      cleanString(actorEmail, 254),
      cleanString(action, 120),
      cleanString(resourceType, 80),
      cleanString(resourceId, 128),
      cleanString(details, 1000),
      nowIso()
    );
  } catch (err) {
    console.warn('Audit log write warning:', err instanceof Error ? err.message : err);
  }
}

function getSiteSettingsObj() {
  const row = db.prepare('SELECT data, updatedAt FROM site_settings WHERE id = ?').get('public') as
    | { data: string; updatedAt: string }
    | undefined;
  const parsed = row ? safeJsonParse<Record<string, unknown>>(row.data, {}) : {};
  return {
    ...DEFAULT_SITE_SETTINGS,
    ...parsed,
    updatedAt: row?.updatedAt || nowIso(),
  };
}

function mapUserProfile(row: Record<string, unknown>) {
  return {
    uid: String(row.uid || ''),
    fullName: String(row.fullName || ''),
    email: String(row.email || ''),
    photoURL: String(row.photoURL || ''),
    role: String(row.role || 'student'),
    accountStatus: String(row.accountStatus || 'active'),
    bio: String(row.bio || ''),
    adminNotes: String(row.adminNotes || ''),
    enrolledCourseIds: safeJsonParse<string[]>(row.enrolledCourseIds, []),
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || ''),
    lastLoginAt: String(row.lastLoginAt || ''),
  };
}

function mapCourse(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    title: String(row.title),
    slug: String(row.slug),
    shortDescription: String(row.shortDescription || ''),
    description: String(row.description || ''),
    categoryIds: safeJsonParse<string[]>(row.categoryIds, []),
    thumbnailUrl: String(row.thumbnailUrl || ''),
    icon: String(row.icon || 'Shield'),
    difficulty: String(row.difficulty || 'Beginner'),
    instructorId: String(row.instructorId || ''),
    instructorName: String(row.instructorName || ''),
    learningObjectives: safeJsonParse<string[]>(row.learningObjectives, []),
    prerequisites: safeJsonParse<string[]>(row.prerequisites, []),
    estimatedDuration: String(row.estimatedDuration || '4 Hours'),
    language: String(row.language || 'English'),
    displayOrder: Number(row.displayOrder || 0),
    seoTitle: String(row.seoTitle || ''),
    seoDescription: String(row.seoDescription || ''),
    status: String(row.status || 'draft'),
    publishedAt: row.publishedAt ? String(row.publishedAt) : undefined,
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || ''),
  };
}

function mapLesson(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    courseId: String(row.courseId || ''),
    categoryId: String(row.categoryId),
    title: String(row.title),
    subtitle: String(row.subtitle || ''),
    slug: String(row.slug),
    description: String(row.description || ''),
    contentJSON: safeJsonParse<Record<string, unknown>>(row.contentJSON, {}),
    sanitizedContentHTML: String(row.sanitizedContentHTML || ''),
    attachments: safeJsonParse<unknown[]>(row.attachments, []),
    videoReferences: safeJsonParse<string[]>(row.videoReferences, []),
    learningObjectives: safeJsonParse<string[]>(row.learningObjectives, []),
    lessonOrder: Number(row.lessonOrder || 0),
    estimatedDuration: String(row.estimatedDuration || '25 mins'),
    tags: safeJsonParse<string[]>(row.tags, []),
    icon: String(row.icon || 'Terminal'),
    status: String(row.status || 'draft'),
    authorId: String(row.authorId || ''),
    authorName: String(row.authorName || ''),
    publishedAt: row.publishedAt ? String(row.publishedAt) : undefined,
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || ''),
  };
}

function mapVideo(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description || ''),
    courseId: String(row.courseId || ''),
    categoryId: String(row.categoryId || ''),
    videoUrl: String(row.videoUrl),
    storagePath: String(row.storagePath || ''),
    thumbnailUrl: String(row.thumbnailUrl || ''),
    duration: String(row.duration || '10:00'),
    tags: safeJsonParse<string[]>(row.tags, []),
    displayOrder: Number(row.displayOrder || 0),
    status: String(row.status || 'draft'),
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || ''),
  };
}

apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'isosentinel-api',
    database: 'sqlite',
    timestamp: nowIso(),
  });
});

// ======================== AUTH & SESSION (SQLITE + SCRYPT) ========================

apiRouter.post('/auth/register', rateLimit({ windowMs: 60000, max: 15, keyPrefix: 'register' }), (req, res) => {
  const settings = getSiteSettingsObj();
  if (settings.allowStudentRegistration === false) {
    return res.status(403).json({ error: 'Public student registration is currently disabled by administrators.' });
  }

  const fullName = cleanString(req.body?.fullName, 120);
  const email = cleanString(req.body?.email, 254).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!fullName || !isValidEmail(email)) {
    return res.status(400).json({ error: 'Valid full name and email address are required.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
  }

  const existing = db.prepare('SELECT uid FROM users WHERE LOWER(email) = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email address already exists.' });
  }

  const uid = genId('usr');
  const ts = nowIso();
  const passwordHash = hashPassword(password);

  db.prepare(
    `INSERT INTO users (uid, fullName, email, passwordHash, photoURL, role, accountStatus, bio, adminNotes, enrolledCourseIds, createdAt, updatedAt, lastLoginAt)
     VALUES (?, ?, ?, ?, '', 'student', 'active', '', '', '[]', ?, ?, ?)`
  ).run(uid, fullName, email, passwordHash, ts, ts, ts);

  const row = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as Record<string, unknown>;
  const token = createSessionToken(uid, email);
  setSessionCookie(res, token);

  return res.status(201).json({
    token,
    uid,
    email,
    name: fullName,
    role: 'student',
    isAdmin: false,
    profile: mapUserProfile(row),
  });
});

apiRouter.post('/auth/login', rateLimit({ windowMs: 60000, max: 20, keyPrefix: 'login' }), (req, res) => {
  const email = cleanString(req.body?.email, 254).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    return res.status(400).json({ error: 'Email address and password are required.' });
  }

  const userRow = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email) as
    | Record<string, unknown>
    | undefined;

  if (!userRow || !verifyPassword(password, String(userRow.passwordHash || ''))) {
    return res.status(401).json({ error: 'Invalid email address or password.' });
  }

  if (userRow.accountStatus !== 'active') {
    return res.status(403).json({ error: 'This account has been suspended by an administrator.' });
  }

  const uid = String(userRow.uid);
  const ts = nowIso();
  db.prepare('UPDATE users SET lastLoginAt = ?, updatedAt = ? WHERE uid = ?').run(ts, ts, uid);

  const adminRow = db.prepare("SELECT role FROM admins WHERE uid = ? AND status = 'active'").get(uid) as
    | { role: string }
    | undefined;
  const isAdmin = Boolean(adminRow);
  const role = adminRow ? adminRow.role : 'student';

  const updatedRow = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as Record<string, unknown>;
  const token = createSessionToken(uid, String(userRow.email));
  setSessionCookie(res, token);

  return res.json({
    token,
    uid,
    email: String(userRow.email),
    name: String(userRow.fullName),
    role,
    isAdmin,
    profile: mapUserProfile(updatedRow),
  });
});

apiRouter.post('/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  return res.json({ loggedOut: true });
});

apiRouter.get('/auth/session', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const row = db.prepare('SELECT * FROM users WHERE uid = ?').get(user.uid) as Record<string, unknown> | undefined;
  if (!row) return res.status(401).json({ error: 'User session not found.' });
  return res.json({
    uid: user.uid,
    email: user.email,
    name: user.name,
    role: user.role,
    isAdmin: user.isAdmin,
    accountStatus: user.accountStatus,
    profile: mapUserProfile(row),
  });
});

apiRouter.get('/auth/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const row = db.prepare('SELECT * FROM users WHERE uid = ?').get(req.authUser!.uid) as
    | Record<string, unknown>
    | undefined;
  if (!row) return res.status(404).json({ error: 'Profile not found.' });
  return res.json(mapUserProfile(row));
});

apiRouter.patch('/auth/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const fullName = cleanString(req.body?.fullName, 120);
  const bio = cleanString(req.body?.bio, 600);
  const photoURL = cleanString(req.body?.photoURL, 1000);

  if (!fullName) {
    return res.status(400).json({ error: 'Full name is required.' });
  }
  if (photoURL && !isSafeHttpUrl(photoURL)) {
    return res.status(400).json({ error: 'Invalid photo URL.' });
  }

  const ts = nowIso();
  if (photoURL) {
    db.prepare('UPDATE users SET fullName = ?, bio = ?, photoURL = ?, updatedAt = ? WHERE uid = ?').run(
      fullName,
      bio,
      photoURL,
      ts,
      user.uid
    );
  } else {
    db.prepare('UPDATE users SET fullName = ?, bio = ?, updatedAt = ? WHERE uid = ?').run(fullName, bio, ts, user.uid);
  }

  const updated = db.prepare('SELECT * FROM users WHERE uid = ?').get(user.uid) as Record<string, unknown>;
  return res.json(mapUserProfile(updated));
});

apiRouter.post('/auth/change-password', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
  }

  const row = db.prepare('SELECT passwordHash FROM users WHERE uid = ?').get(user.uid) as
    | { passwordHash: string }
    | undefined;
  if (!row || !verifyPassword(currentPassword, row.passwordHash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }

  db.prepare('UPDATE users SET passwordHash = ?, updatedAt = ? WHERE uid = ?').run(
    hashPassword(newPassword),
    nowIso(),
    user.uid
  );
  return res.json({ updated: true });
});

// ======================== ONE-TIME FIRST ADMIN BOOTSTRAP ========================

apiRouter.get('/admin/bootstrap/status', (_req, res) => {
  const setup = db.prepare('SELECT initialized, lockedAt FROM bootstrap_config WHERE id = ?').get('adminSetup') as
    | { initialized: number; lockedAt: string | null }
    | undefined;
  return res.json({
    initialized: Boolean(setup?.initialized),
    lockedAt: setup?.lockedAt || null,
  });
});

apiRouter.post(
  '/admin/bootstrap',
  rateLimit({ windowMs: 60000, max: 10, keyPrefix: 'bootstrap' }),
  (req, res) => {
    const fullName = cleanString(req.body?.fullName, 120) || 'ISOSENTINEL Administrator';
    const email = cleanString(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'A valid administrator email address is required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Administrator password must be at least 8 characters long.' });
    }

    const tx = db.transaction(() => {
      const existingSetup = db
        .prepare('SELECT initialized FROM bootstrap_config WHERE id = ?')
        .get('adminSetup') as { initialized: number } | undefined;
      if (existingSetup?.initialized) {
        return { conflict: true as const };
      }

      const ts = nowIso();
      const existingUser = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email) as
        | Record<string, unknown>
        | undefined;

      let uid: string;
      if (existingUser) {
        if (!verifyPassword(password, String(existingUser.passwordHash || ''))) {
          return { badPassword: true as const };
        }
        uid = String(existingUser.uid);
        db.prepare("UPDATE users SET fullName = ?, role = 'admin', accountStatus = 'active', updatedAt = ?, lastLoginAt = ? WHERE uid = ?").run(
          fullName,
          ts,
          ts,
          uid
        );
      } else {
        uid = genId('adm');
        db.prepare(
          `INSERT INTO users (uid, fullName, email, passwordHash, photoURL, role, accountStatus, bio, adminNotes, enrolledCourseIds, createdAt, updatedAt, lastLoginAt)
           VALUES (?, ?, ?, ?, '', 'admin', 'active', '', '', '[]', ?, ?, ?)`
        ).run(uid, fullName, email, hashPassword(password), ts, ts, ts);
      }

      db.prepare(
        `INSERT OR REPLACE INTO admins (uid, email, fullName, role, status, createdBy, createdAt, updatedAt)
         VALUES (?, ?, ?, 'admin', 'active', ?, ?, ?)`
      ).run(uid, email, fullName, uid, ts, ts);

      db.prepare(
        `INSERT OR REPLACE INTO bootstrap_config (id, initialized, firstAdminUid, firstAdminEmail, lockedAt)
         VALUES ('adminSetup', 1, ?, ?, ?)`
      ).run(uid, email, ts);

      writeAuditLog(uid, email, 'ADMIN_BOOTSTRAP_COMPLETED', 'admin', uid, 'First administrator provisioned in SQLite and setup locked.');

      const profileRow = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as Record<string, unknown>;
      return { conflict: false as const, badPassword: false as const, uid, profileRow };
    });

    const outcome = tx();
    if ('conflict' in outcome && outcome.conflict) {
      return res.status(409).json({ error: 'First administrator setup is already permanently locked.' });
    }
    if ('badPassword' in outcome && outcome.badPassword) {
      return res.status(401).json({ error: 'Email already exists with a different password.' });
    }

    const token = createSessionToken(outcome.uid, email);
    setSessionCookie(res, token);

    return res.status(201).json({
      initialized: true,
      token,
      uid: outcome.uid,
      email,
      name: fullName,
      role: 'admin',
      isAdmin: true,
      profile: mapUserProfile(outcome.profileRow),
    });
  }
);

// ======================== CATEGORIES ========================

apiRouter.get('/categories', optionalAuth, (req: AuthedRequest, res: Response) => {
  if (req.authUser?.isAdmin && req.query.scope === 'all') {
    const items = db.prepare('SELECT * FROM categories ORDER BY displayOrder ASC, createdAt DESC').all();
    return res.json(items);
  }
  const items = db.prepare("SELECT * FROM categories WHERE status = 'active' ORDER BY displayOrder ASC, createdAt DESC").all();
  return res.json(items);
});

apiRouter.post('/categories', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const name = cleanString(req.body?.name, 120);
  if (!name) return res.status(400).json({ error: 'Category name is required.' });

  const id = isValidId(req.body?.id) ? req.body.id : genId('cat');
  const slug = cleanString(req.body?.slug, 140) || slugifyServer(name);
  const ts = nowIso();
  const status = req.body?.status === 'inactive' ? 'inactive' : 'active';

  db.prepare(
    `INSERT INTO categories (id, name, slug, description, icon, imageUrl, color, displayOrder, status, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    name,
    slug,
    cleanString(req.body?.description, 1000),
    cleanString(req.body?.icon, 60) || 'Shield',
    cleanString(req.body?.imageUrl, 1000),
    cleanString(req.body?.color, 40) || 'cyber-cyan',
    Number(req.body?.displayOrder ?? 0) || 0,
    status,
    ts,
    ts
  );

  writeAuditLog(user.uid, user.email, 'CATEGORY_CREATED', 'category', id, `Created category "${name}"`);
  return res.status(201).json(db.prepare('SELECT * FROM categories WHERE id = ?').get(id));
});

apiRouter.patch('/categories/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid category ID.' });

  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Category not found.' });

  const next = {
    name: req.body?.name !== undefined ? cleanString(req.body.name, 120) : String(existing.name),
    slug: req.body?.slug !== undefined ? cleanString(req.body.slug, 140) : String(existing.slug),
    description: req.body?.description !== undefined ? cleanString(req.body.description, 1000) : String(existing.description),
    icon: req.body?.icon !== undefined ? cleanString(req.body.icon, 60) : String(existing.icon),
    imageUrl: req.body?.imageUrl !== undefined ? cleanString(req.body.imageUrl, 1000) : String(existing.imageUrl),
    color: req.body?.color !== undefined ? cleanString(req.body.color, 40) : String(existing.color),
    displayOrder: req.body?.displayOrder !== undefined ? Number(req.body.displayOrder) || 0 : Number(existing.displayOrder),
    status: req.body?.status === 'active' || req.body?.status === 'inactive' ? req.body.status : String(existing.status),
  };

  db.prepare(
    `UPDATE categories SET name = ?, slug = ?, description = ?, icon = ?, imageUrl = ?, color = ?, displayOrder = ?, status = ?, updatedAt = ?
     WHERE id = ?`
  ).run(next.name, next.slug, next.description, next.icon, next.imageUrl, next.color, next.displayOrder, next.status, nowIso(), id);

  writeAuditLog(user.uid, user.email, 'CATEGORY_UPDATED', 'category', id, 'Updated category');
  return res.json(db.prepare('SELECT * FROM categories WHERE id = ?').get(id));
});

apiRouter.delete('/categories/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid category ID.' });

  const courses = db.prepare("SELECT id, categoryIds, status FROM courses WHERE status != 'archived'").all() as Array<{
    id: string;
    categoryIds: string;
    status: string;
  }>;
  const linkedActive = courses.filter((c) => safeJsonParse<string[]>(c.categoryIds, []).includes(id));

  const reassignTo = cleanString(req.query.reassignTo || req.body?.reassignTo, 128);
  if (linkedActive.length > 0 && !reassignTo) {
    return res.status(409).json({
      error: `Category is assigned to ${linkedActive.length} course(s). Reassign them before deleting.`,
      linkedCourseCount: linkedActive.length,
    });
  }

  if (linkedActive.length > 0 && reassignTo && isValidId(reassignTo)) {
    const ts = nowIso();
    const updateCourseStmt = db.prepare('UPDATE courses SET categoryIds = ?, updatedAt = ? WHERE id = ?');
    for (const c of linkedActive) {
      const nextCats = Array.from(
        new Set(safeJsonParse<string[]>(c.categoryIds, []).filter((x) => x !== id).concat(reassignTo))
      );
      updateCourseStmt.run(JSON.stringify(nextCats), ts, c.id);
    }
  }

  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  writeAuditLog(user.uid, user.email, 'CATEGORY_DELETED', 'category', id, 'Deleted category');
  return res.json({ deleted: true, id });
});

// ======================== COURSES ========================

apiRouter.get('/courses', optionalAuth, (req: AuthedRequest, res: Response) => {
  if (req.authUser?.isAdmin && req.query.scope === 'all') {
    const rows = db.prepare('SELECT * FROM courses ORDER BY displayOrder ASC, createdAt DESC').all() as Array<Record<string, unknown>>;
    return res.json(rows.map(mapCourse));
  }
  const rows = db
    .prepare("SELECT * FROM courses WHERE status = 'published' ORDER BY displayOrder ASC, createdAt DESC")
    .all() as Array<Record<string, unknown>>;
  return res.json(rows.map(mapCourse));
});

apiRouter.post('/courses', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const title = cleanString(req.body?.title, 160);
  if (!title) return res.status(400).json({ error: 'Course title is required.' });

  const id = isValidId(req.body?.id) ? req.body.id : genId('crs');
  const status = ['draft', 'published', 'archived'].includes(req.body?.status) ? req.body.status : 'draft';
  const difficulty = ['Beginner', 'Intermediate', 'Advanced', 'Expert'].includes(req.body?.difficulty)
    ? req.body.difficulty
    : 'Beginner';
  const ts = nowIso();

  db.prepare(
    `INSERT INTO courses (
      id, title, slug, shortDescription, description, categoryIds, thumbnailUrl, icon,
      difficulty, instructorId, instructorName, learningObjectives, prerequisites,
      estimatedDuration, language, displayOrder, seoTitle, seoDescription, status, publishedAt, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    title,
    cleanString(req.body?.slug, 180) || slugifyServer(title),
    cleanString(req.body?.shortDescription, 400),
    cleanString(req.body?.description, 8000),
    JSON.stringify(cleanStringArray(req.body?.categoryIds, 20, 128)),
    cleanString(req.body?.thumbnailUrl, 1000),
    cleanString(req.body?.icon, 60) || 'Shield',
    difficulty,
    user.uid,
    cleanString(req.body?.instructorName, 120) || user.name,
    JSON.stringify(cleanStringArray(req.body?.learningObjectives, 25, 300)),
    JSON.stringify(cleanStringArray(req.body?.prerequisites, 25, 300)),
    cleanString(req.body?.estimatedDuration, 80) || '4 Hours',
    cleanString(req.body?.language, 60) || 'English',
    Number(req.body?.displayOrder ?? 0) || 0,
    cleanString(req.body?.seoTitle, 160),
    cleanString(req.body?.seoDescription, 320),
    status,
    status === 'published' ? ts : null,
    ts,
    ts
  );

  writeAuditLog(user.uid, user.email, 'COURSE_CREATED', 'course', id, `Created course "${title}" (${status})`);
  const created = db.prepare('SELECT * FROM courses WHERE id = ?').get(id) as Record<string, unknown>;
  return res.status(201).json(mapCourse(created));
});

apiRouter.patch('/courses/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid course ID.' });

  const existing = db.prepare('SELECT * FROM courses WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Course not found.' });

  const nextStatus = ['draft', 'published', 'archived'].includes(req.body?.status)
    ? req.body.status
    : String(existing.status);
  const ts = nowIso();
  const publishedAt =
    nextStatus === 'published' ? (existing.publishedAt ? String(existing.publishedAt) : ts) : existing.publishedAt;

  db.prepare(
    `UPDATE courses SET
      title = ?, slug = ?, shortDescription = ?, description = ?, categoryIds = ?, thumbnailUrl = ?,
      icon = ?, difficulty = ?, instructorName = ?, learningObjectives = ?, prerequisites = ?,
      estimatedDuration = ?, language = ?, displayOrder = ?, seoTitle = ?, seoDescription = ?,
      status = ?, publishedAt = ?, updatedAt = ?
     WHERE id = ?`
  ).run(
    req.body?.title !== undefined ? cleanString(req.body.title, 160) : String(existing.title),
    req.body?.slug !== undefined ? cleanString(req.body.slug, 180) : String(existing.slug),
    req.body?.shortDescription !== undefined
      ? cleanString(req.body.shortDescription, 400)
      : String(existing.shortDescription),
    req.body?.description !== undefined ? cleanString(req.body.description, 8000) : String(existing.description),
    req.body?.categoryIds !== undefined
      ? JSON.stringify(cleanStringArray(req.body.categoryIds, 20, 128))
      : String(existing.categoryIds),
    req.body?.thumbnailUrl !== undefined ? cleanString(req.body.thumbnailUrl, 1000) : String(existing.thumbnailUrl),
    req.body?.icon !== undefined ? cleanString(req.body.icon, 60) : String(existing.icon),
    ['Beginner', 'Intermediate', 'Advanced', 'Expert'].includes(req.body?.difficulty)
      ? req.body.difficulty
      : String(existing.difficulty),
    req.body?.instructorName !== undefined
      ? cleanString(req.body.instructorName, 120)
      : String(existing.instructorName),
    req.body?.learningObjectives !== undefined
      ? JSON.stringify(cleanStringArray(req.body.learningObjectives, 25, 300))
      : String(existing.learningObjectives),
    req.body?.prerequisites !== undefined
      ? JSON.stringify(cleanStringArray(req.body.prerequisites, 25, 300))
      : String(existing.prerequisites),
    req.body?.estimatedDuration !== undefined
      ? cleanString(req.body.estimatedDuration, 80)
      : String(existing.estimatedDuration),
    req.body?.language !== undefined ? cleanString(req.body.language, 60) : String(existing.language),
    req.body?.displayOrder !== undefined ? Number(req.body.displayOrder) || 0 : Number(existing.displayOrder),
    req.body?.seoTitle !== undefined ? cleanString(req.body.seoTitle, 160) : String(existing.seoTitle),
    req.body?.seoDescription !== undefined
      ? cleanString(req.body.seoDescription, 320)
      : String(existing.seoDescription),
    nextStatus,
    publishedAt || null,
    ts,
    id
  );

  writeAuditLog(user.uid, user.email, 'COURSE_UPDATED', 'course', id, 'Updated course');
  const updated = db.prepare('SELECT * FROM courses WHERE id = ?').get(id) as Record<string, unknown>;
  return res.json(mapCourse(updated));
});

apiRouter.delete('/courses/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid course ID.' });
  db.prepare('DELETE FROM courses WHERE id = ?').run(id);
  writeAuditLog(user.uid, user.email, 'COURSE_DELETED', 'course', id, 'Deleted course');
  return res.json({ deleted: true, id });
});

apiRouter.post('/courses/:id/enroll', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid course ID.' });

  const course = db.prepare('SELECT id, status FROM courses WHERE id = ?').get(id) as
    | { id: string; status: string }
    | undefined;
  if (!course || (course.status !== 'published' && !user.isAdmin)) {
    return res.status(404).json({ error: 'Published course not found.' });
  }

  const nextEnrolled = Array.from(new Set([...user.enrolledCourseIds, id]));
  db.prepare('UPDATE users SET enrolledCourseIds = ?, updatedAt = ? WHERE uid = ?').run(
    JSON.stringify(nextEnrolled),
    nowIso(),
    user.uid
  );

  return res.json({ enrolled: true, enrolledCourseIds: nextEnrolled });
});

// ======================== LESSONS ========================

apiRouter.get('/lessons', optionalAuth, (req: AuthedRequest, res: Response) => {
  if (req.authUser?.isAdmin && req.query.scope === 'all') {
    const rows = db.prepare('SELECT * FROM lessons ORDER BY lessonOrder ASC, createdAt DESC').all() as Array<Record<string, unknown>>;
    return res.json(rows.map(mapLesson));
  }
  const rows = db
    .prepare("SELECT * FROM lessons WHERE status = 'published' ORDER BY lessonOrder ASC, createdAt DESC")
    .all() as Array<Record<string, unknown>>;
  return res.json(rows.map(mapLesson));
});

apiRouter.post('/lessons', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const title = cleanString(req.body?.title, 200);
  const categoryId = cleanString(req.body?.categoryId, 128);
  if (!title || !categoryId) return res.status(400).json({ error: 'Lesson title and categoryId are required.' });

  const id = isValidId(req.body?.id) ? req.body.id : genId('lsn');
  const status = req.body?.status === 'published' ? 'published' : 'draft';
  const rawHtml = typeof req.body?.sanitizedContentHTML === 'string' ? req.body.sanitizedContentHTML : '';
  const ts = nowIso();

  db.prepare(
    `INSERT INTO lessons (
      id, courseId, categoryId, title, subtitle, slug, description, contentJSON,
      sanitizedContentHTML, attachments, videoReferences, learningObjectives, lessonOrder,
      estimatedDuration, tags, icon, status, authorId, authorName, publishedAt, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    cleanString(req.body?.courseId, 128),
    categoryId,
    title,
    cleanString(req.body?.subtitle, 240),
    cleanString(req.body?.slug, 220) || slugifyServer(title),
    cleanString(req.body?.description, 1000),
    JSON.stringify(req.body?.contentJSON && typeof req.body.contentJSON === 'object' ? req.body.contentJSON : {}),
    sanitizeHtmlBasic(rawHtml),
    JSON.stringify(Array.isArray(req.body?.attachments) ? req.body.attachments : []),
    JSON.stringify(cleanStringArray(req.body?.videoReferences, 20, 128)),
    JSON.stringify(cleanStringArray(req.body?.learningObjectives, 20, 300)),
    Number(req.body?.lessonOrder ?? 0) || 0,
    cleanString(req.body?.estimatedDuration, 60) || '25 mins',
    JSON.stringify(cleanStringArray(req.body?.tags, 20, 60)),
    cleanString(req.body?.icon, 60) || 'Terminal',
    status,
    user.uid,
    cleanString(req.body?.authorName, 120) || user.name,
    status === 'published' ? ts : null,
    ts,
    ts
  );

  writeAuditLog(user.uid, user.email, 'LESSON_CREATED', 'lesson', id, `Created lesson "${title}" (${status})`);
  const created = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as Record<string, unknown>;
  return res.status(201).json(mapLesson(created));
});

apiRouter.patch('/lessons/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid lesson ID.' });

  const existing = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Lesson not found.' });

  const nextStatus =
    req.body?.status === 'draft' || req.body?.status === 'published' ? req.body.status : String(existing.status);
  const ts = nowIso();
  const publishedAt =
    nextStatus === 'published' ? (existing.publishedAt ? String(existing.publishedAt) : ts) : existing.publishedAt;

  db.prepare(
    `UPDATE lessons SET
      courseId = ?, categoryId = ?, title = ?, subtitle = ?, slug = ?, description = ?,
      contentJSON = ?, sanitizedContentHTML = ?, attachments = ?, videoReferences = ?,
      learningObjectives = ?, lessonOrder = ?, estimatedDuration = ?, tags = ?, icon = ?,
      status = ?, publishedAt = ?, updatedAt = ?
     WHERE id = ?`
  ).run(
    req.body?.courseId !== undefined ? cleanString(req.body.courseId, 128) : String(existing.courseId),
    req.body?.categoryId !== undefined ? cleanString(req.body.categoryId, 128) : String(existing.categoryId),
    req.body?.title !== undefined ? cleanString(req.body.title, 200) : String(existing.title),
    req.body?.subtitle !== undefined ? cleanString(req.body.subtitle, 240) : String(existing.subtitle),
    req.body?.slug !== undefined ? cleanString(req.body.slug, 220) : String(existing.slug),
    req.body?.description !== undefined ? cleanString(req.body.description, 1000) : String(existing.description),
    req.body?.contentJSON && typeof req.body.contentJSON === 'object'
      ? JSON.stringify(req.body.contentJSON)
      : String(existing.contentJSON),
    typeof req.body?.sanitizedContentHTML === 'string'
      ? sanitizeHtmlBasic(req.body.sanitizedContentHTML)
      : String(existing.sanitizedContentHTML),
    Array.isArray(req.body?.attachments) ? JSON.stringify(req.body.attachments) : String(existing.attachments),
    req.body?.videoReferences !== undefined
      ? JSON.stringify(cleanStringArray(req.body.videoReferences, 20, 128))
      : String(existing.videoReferences),
    req.body?.learningObjectives !== undefined
      ? JSON.stringify(cleanStringArray(req.body.learningObjectives, 20, 300))
      : String(existing.learningObjectives),
    req.body?.lessonOrder !== undefined ? Number(req.body.lessonOrder) || 0 : Number(existing.lessonOrder),
    req.body?.estimatedDuration !== undefined
      ? cleanString(req.body.estimatedDuration, 60)
      : String(existing.estimatedDuration),
    req.body?.tags !== undefined ? JSON.stringify(cleanStringArray(req.body.tags, 20, 60)) : String(existing.tags),
    req.body?.icon !== undefined ? cleanString(req.body.icon, 60) : String(existing.icon),
    nextStatus,
    publishedAt || null,
    ts,
    id
  );

  writeAuditLog(user.uid, user.email, 'LESSON_UPDATED', 'lesson', id, 'Updated lesson');
  const updated = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as Record<string, unknown>;
  return res.json(mapLesson(updated));
});

apiRouter.delete('/lessons/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid lesson ID.' });
  db.prepare('DELETE FROM lessons WHERE id = ?').run(id);
  writeAuditLog(user.uid, user.email, 'LESSON_DELETED', 'lesson', id, 'Deleted lesson');
  return res.json({ deleted: true, id });
});

// ======================== VIDEOS ========================

apiRouter.get('/videos', optionalAuth, (req: AuthedRequest, res: Response) => {
  if (req.authUser?.isAdmin && req.query.scope === 'all') {
    const rows = db.prepare('SELECT * FROM videos ORDER BY displayOrder ASC, createdAt DESC').all() as Array<Record<string, unknown>>;
    return res.json(rows.map(mapVideo));
  }
  const rows = db
    .prepare("SELECT * FROM videos WHERE status = 'published' ORDER BY displayOrder ASC, createdAt DESC")
    .all() as Array<Record<string, unknown>>;
  return res.json(rows.map(mapVideo));
});

apiRouter.post('/videos', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const title = cleanString(req.body?.title, 200);
  const videoUrl = cleanString(req.body?.videoUrl, 1500);
  if (!title || !videoUrl || !isSafeHttpUrl(videoUrl)) {
    return res.status(400).json({ error: 'Valid video title and HTTP/HTTPS/uploaded videoUrl are required.' });
  }

  const id = isValidId(req.body?.id) ? req.body.id : genId('vid');
  const status = req.body?.status === 'published' ? 'published' : 'draft';
  const ts = nowIso();

  db.prepare(
    `INSERT INTO videos (id, title, description, courseId, categoryId, videoUrl, storagePath, thumbnailUrl, duration, tags, displayOrder, status, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    title,
    cleanString(req.body?.description, 2000),
    cleanString(req.body?.courseId, 128),
    cleanString(req.body?.categoryId, 128),
    videoUrl,
    cleanString(req.body?.storagePath, 500),
    cleanString(req.body?.thumbnailUrl, 1500),
    cleanString(req.body?.duration, 40) || '10:00',
    JSON.stringify(cleanStringArray(req.body?.tags, 15, 60)),
    Number(req.body?.displayOrder ?? 0) || 0,
    status,
    ts,
    ts
  );

  writeAuditLog(user.uid, user.email, 'VIDEO_CREATED', 'video', id, `Created video "${title}"`);
  const created = db.prepare('SELECT * FROM videos WHERE id = ?').get(id) as Record<string, unknown>;
  return res.status(201).json(mapVideo(created));
});

apiRouter.patch('/videos/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid video ID.' });

  const existing = db.prepare('SELECT * FROM videos WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Video not found.' });

  let nextVideoUrl = String(existing.videoUrl);
  if (req.body?.videoUrl !== undefined) {
    const candidate = cleanString(req.body.videoUrl, 1500);
    if (!isSafeHttpUrl(candidate)) return res.status(400).json({ error: 'Invalid videoUrl.' });
    nextVideoUrl = candidate;
  }

  db.prepare(
    `UPDATE videos SET
      title = ?, description = ?, courseId = ?, categoryId = ?, videoUrl = ?, storagePath = ?,
      thumbnailUrl = ?, duration = ?, tags = ?, displayOrder = ?, status = ?, updatedAt = ?
     WHERE id = ?`
  ).run(
    req.body?.title !== undefined ? cleanString(req.body.title, 200) : String(existing.title),
    req.body?.description !== undefined ? cleanString(req.body.description, 2000) : String(existing.description),
    req.body?.courseId !== undefined ? cleanString(req.body.courseId, 128) : String(existing.courseId),
    req.body?.categoryId !== undefined ? cleanString(req.body.categoryId, 128) : String(existing.categoryId),
    nextVideoUrl,
    req.body?.storagePath !== undefined ? cleanString(req.body.storagePath, 500) : String(existing.storagePath),
    req.body?.thumbnailUrl !== undefined ? cleanString(req.body.thumbnailUrl, 1500) : String(existing.thumbnailUrl),
    req.body?.duration !== undefined ? cleanString(req.body.duration, 40) : String(existing.duration),
    req.body?.tags !== undefined ? JSON.stringify(cleanStringArray(req.body.tags, 15, 60)) : String(existing.tags),
    req.body?.displayOrder !== undefined ? Number(req.body.displayOrder) || 0 : Number(existing.displayOrder),
    req.body?.status === 'draft' || req.body?.status === 'published' ? req.body.status : String(existing.status),
    nowIso(),
    id
  );

  writeAuditLog(user.uid, user.email, 'VIDEO_UPDATED', 'video', id, 'Updated video');
  const updated = db.prepare('SELECT * FROM videos WHERE id = ?').get(id) as Record<string, unknown>;
  return res.json(mapVideo(updated));
});

apiRouter.delete('/videos/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid video ID.' });
  db.prepare('DELETE FROM videos WHERE id = ?').run(id);
  writeAuditLog(user.uid, user.email, 'VIDEO_DELETED', 'video', id, 'Deleted video');
  return res.json({ deleted: true, id });
});

// ======================== ASSESSMENTS & SERVER-GRADED QUIZZES ========================

apiRouter.get('/assessments', optionalAuth, (req: AuthedRequest, res: Response) => {
  if (req.authUser?.isAdmin && req.query.scope === 'all') {
    return res.json(db.prepare('SELECT * FROM assessments ORDER BY createdAt DESC').all());
  }
  return res.json(db.prepare("SELECT * FROM assessments WHERE status = 'published' ORDER BY createdAt DESC").all());
});

apiRouter.get('/assessments/:id', optionalAuth, (req: AuthedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid assessment ID.' });

  const assessment = db.prepare('SELECT * FROM assessments WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!assessment) return res.status(404).json({ error: 'Assessment not found.' });
  if (assessment.status !== 'published' && !req.authUser?.isAdmin) {
    return res.status(403).json({ error: 'Assessment is not published.' });
  }

  const rows = req.authUser?.isAdmin
    ? (db.prepare('SELECT * FROM assessment_questions WHERE assessmentId = ? ORDER BY sortOrder ASC').all(id) as Array<
        Record<string, unknown>
      >)
    : (db
        .prepare(
          "SELECT id, assessmentId, question, questionType, options, points, difficulty, sortOrder, status FROM assessment_questions WHERE assessmentId = ? AND status = 'published' ORDER BY sortOrder ASC"
        )
        .all(id) as Array<Record<string, unknown>>);

  const questions = rows.map((q) => {
    const base = {
      id: String(q.id),
      assessmentId: String(q.assessmentId),
      question: String(q.question),
      questionType: String(q.questionType),
      options: safeJsonParse<string[]>(q.options, []),
      points: Number(q.points || 1),
      difficulty: String(q.difficulty || 'Intermediate'),
      order: Number(q.sortOrder || 0),
      status: String(q.status || 'published'),
    };
    if (req.authUser?.isAdmin) {
      return {
        ...base,
        correctAnswer: String(q.correctAnswer || ''),
        explanation: String(q.explanation || ''),
      };
    }
    return base;
  });

  return res.json({ assessment, questions });
});

apiRouter.post('/assessments', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const title = cleanString(req.body?.title, 200);
  if (!title) return res.status(400).json({ error: 'Assessment title is required.' });

  const id = isValidId(req.body?.id) ? req.body.id : genId('asm');
  const status = req.body?.status === 'published' ? 'published' : 'draft';
  const difficulty = ['Beginner', 'Intermediate', 'Advanced', 'Expert'].includes(req.body?.difficulty)
    ? req.body.difficulty
    : 'Intermediate';
  const duration = Math.max(1, Number(req.body?.duration ?? 20) || 20);
  const passingScore = Math.min(100, Math.max(1, Number(req.body?.passingScore ?? 70) || 70));
  const maximumAttempts = Math.max(1, Number(req.body?.maximumAttempts ?? 5) || 5);
  const ts = nowIso();

  const saveTx = db.transaction(() => {
    const existing = db.prepare('SELECT createdAt FROM assessments WHERE id = ?').get(id) as
      | { createdAt: string }
      | undefined;
    db.prepare(
      `INSERT OR REPLACE INTO assessments (id, title, description, courseId, lessonId, difficulty, duration, passingScore, maximumAttempts, status, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      title,
      cleanString(req.body?.description, 2000),
      cleanString(req.body?.courseId, 128),
      cleanString(req.body?.lessonId, 128),
      difficulty,
      duration,
      passingScore,
      maximumAttempts,
      status,
      existing?.createdAt || ts,
      ts
    );

    if (Array.isArray(req.body?.questions)) {
      db.prepare('DELETE FROM assessment_questions WHERE assessmentId = ?').run(id);
      const insertQ = db.prepare(
        `INSERT INTO assessment_questions (id, assessmentId, question, questionType, options, correctAnswer, explanation, points, difficulty, sortOrder, status, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (let idx = 0; idx < req.body.questions.length; idx++) {
        const q = req.body.questions[idx];
        const qId = isValidId(q?.id) ? q.id : genId('qst');
        const qText = cleanString(q?.question, 2000);
        if (!qText) continue;
        const qType = ['multiple_choice', 'true_false', 'multiple_select', 'short_answer'].includes(q?.questionType)
          ? q.questionType
          : 'multiple_choice';
        insertQ.run(
          qId,
          id,
          qText,
          qType,
          JSON.stringify(cleanStringArray(q?.options, 10, 400)),
          cleanString(String(q?.correctAnswer ?? ''), 1000),
          cleanString(q?.explanation, 2000),
          Math.max(1, Number(q?.points ?? 1) || 1),
          ['Beginner', 'Intermediate', 'Advanced', 'Expert'].includes(q?.difficulty) ? q.difficulty : difficulty,
          Number(q?.order ?? idx) || idx,
          status,
          ts,
          ts
        );
      }
    }
  });

  saveTx();
  writeAuditLog(user.uid, user.email, 'ASSESSMENT_SAVED', 'assessment', id, `Saved assessment "${title}"`);
  return res.status(201).json(db.prepare('SELECT * FROM assessments WHERE id = ?').get(id));
});

apiRouter.delete('/assessments/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid assessment ID.' });
  db.prepare('DELETE FROM assessments WHERE id = ?').run(id);
  writeAuditLog(user.uid, user.email, 'ASSESSMENT_DELETED', 'assessment', id, 'Deleted assessment');
  return res.json({ deleted: true, id });
});

apiRouter.post(
  '/assessments/:id/submit',
  rateLimit({ windowMs: 60000, max: 20, keyPrefix: 'submit_quiz' }),
  requireAuth,
  (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const { id } = req.params;
    if (!isValidId(id)) return res.status(400).json({ error: 'Invalid assessment ID.' });

    const assessment = db.prepare('SELECT * FROM assessments WHERE id = ?').get(id) as
      | {
          id: string;
          title: string;
          courseId: string;
          lessonId: string;
          passingScore: number;
          maximumAttempts: number;
          status: string;
        }
      | undefined;

    if (!assessment) return res.status(404).json({ error: 'Assessment not found.' });
    if (assessment.status !== 'published' && !user.isAdmin) {
      return res.status(403).json({ error: 'Assessment is not currently open.' });
    }

    const priorCountRow = db
      .prepare('SELECT COUNT(*) as cnt FROM assessment_attempts WHERE studentId = ? AND assessmentId = ?')
      .get(user.uid, id) as { cnt: number };
    const attemptNumber = (priorCountRow?.cnt || 0) + 1;

    if (!user.isAdmin && attemptNumber > (assessment.maximumAttempts || 5)) {
      return res.status(403).json({
        error: `Maximum attempts (${assessment.maximumAttempts}) reached for this assessment.`,
      });
    }

    const activeQuestions = db
      .prepare(
        user.isAdmin
          ? 'SELECT * FROM assessment_questions WHERE assessmentId = ? ORDER BY sortOrder ASC'
          : "SELECT * FROM assessment_questions WHERE assessmentId = ? AND status = 'published' ORDER BY sortOrder ASC"
      )
      .all(id) as Array<{
      id: string;
      question: string;
      questionType: string;
      correctAnswer: string;
      explanation: string;
      points: number;
    }>;

    if (activeQuestions.length === 0) {
      return res.status(400).json({ error: 'No gradable questions configured for this assessment.' });
    }

    const submittedAnswers = (req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {}) as Record<
      string,
      string | string[]
    >;
    const timeTaken = Math.max(0, Number(req.body?.timeTaken ?? 0) || 0);

    let pointsEarnedTotal = 0;
    let pointsPossibleTotal = 0;
    const feedback: Array<Record<string, unknown>> = [];

    for (const q of activeQuestions) {
      const pts = Math.max(1, Number(q.points ?? 1) || 1);
      pointsPossibleTotal += pts;
      const expectedRaw = (q.correctAnswer || '').trim();
      const explanation = q.explanation || '';
      const submittedRaw = submittedAnswers[q.id];

      let isCorrect = false;
      if (q.questionType === 'multiple_select') {
        const expectedSet = expectedRaw
          .split('|')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
          .sort();
        const submittedArr = Array.isArray(submittedRaw)
          ? submittedRaw.map((s) => String(s).trim().toLowerCase()).sort()
          : String(submittedRaw || '')
              .split('|')
              .map((s) => s.trim().toLowerCase())
              .filter(Boolean)
              .sort();
        isCorrect = expectedSet.length > 0 && JSON.stringify(expectedSet) === JSON.stringify(submittedArr);
      } else if (q.questionType === 'short_answer') {
        const accepted = expectedRaw
          .split('|')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        const val = String(submittedRaw || '').trim().toLowerCase();
        isCorrect = accepted.includes(val);
      } else {
        isCorrect = String(submittedRaw ?? '').trim().toLowerCase() === expectedRaw.toLowerCase();
      }

      const earned = isCorrect ? pts : 0;
      pointsEarnedTotal += earned;
      feedback.push({
        questionId: q.id,
        question: q.question,
        correct: isCorrect,
        submittedAnswer: submittedRaw ?? '',
        correctAnswer: expectedRaw,
        explanation,
        pointsEarned: earned,
        pointsPossible: pts,
      });
    }

    const percentage = pointsPossibleTotal > 0 ? Math.round((pointsEarnedTotal / pointsPossibleTotal) * 100) : 0;
    const passed = percentage >= (assessment.passingScore || 70);
    const attemptId = genId('att');
    const ts = nowIso();

    let issuedCertificate: Record<string, unknown> | null = null;

    const commitTx = db.transaction(() => {
      db.prepare(
        `INSERT INTO assessment_attempts (id, studentId, assessmentId, assessmentTitle, submittedAnswers, score, percentage, passed, attemptNumber, timeTaken, submittedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        attemptId,
        user.uid,
        id,
        assessment.title,
        JSON.stringify(submittedAnswers),
        pointsEarnedTotal,
        percentage,
        passed ? 1 : 0,
        attemptNumber,
        timeTaken,
        ts
      );

      const prog = db
        .prepare('SELECT completedLessonIds, passedAssessmentIds FROM student_progress WHERE studentId = ?')
        .get(user.uid) as { completedLessonIds: string; passedAssessmentIds: string } | undefined;

      const completedLessons = new Set(safeJsonParse<string[]>(prog?.completedLessonIds, []));
      const passedAssessments = new Set(safeJsonParse<string[]>(prog?.passedAssessmentIds, []));
      if (passed) {
        passedAssessments.add(id);
        if (assessment.lessonId) passedAssessments.add(assessment.lessonId);
      }

      db.prepare(
        `INSERT OR REPLACE INTO student_progress (id, studentId, courseId, completedLessonIds, passedAssessmentIds, lastAccessedAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        user.uid,
        user.uid,
        assessment.courseId || '',
        JSON.stringify(Array.from(completedLessons)),
        JSON.stringify(Array.from(passedAssessments)),
        ts,
        ts
      );

      if (passed) {
        const existingCert = db
          .prepare("SELECT * FROM certificates WHERE studentId = ? AND assessmentId = ? AND verificationStatus != 'revoked' LIMIT 1")
          .get(user.uid, id) as Record<string, unknown> | undefined;

        if (existingCert) {
          issuedCertificate = existingCert;
        } else {
          const studentName = cleanString(req.body?.studentName, 120) || user.name || 'Security Professional';
          const certificateId = `CERT-ISO-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          db.prepare(
            `INSERT INTO certificates (id, certificateId, studentId, courseId, assessmentId, studentName, courseTitle, score, issueDate, verificationStatus)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified')`
          ).run(
            certificateId,
            certificateId,
            user.uid,
            assessment.courseId || '',
            id,
            studentName,
            assessment.title,
            percentage,
            ts
          );
          issuedCertificate = db.prepare('SELECT * FROM certificates WHERE certificateId = ?').get(certificateId) as Record<
            string,
            unknown
          >;
        }
      }
    });

    commitTx();

    return res.json({
      attemptId,
      score: pointsEarnedTotal,
      pointsPossible: pointsPossibleTotal,
      percentage,
      passed,
      passingScore: assessment.passingScore || 70,
      attemptNumber,
      feedback,
      certificate: issuedCertificate,
    });
  }
);

// ======================== STUDENTS & PROGRESS ========================

apiRouter.get('/students', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM users ORDER BY createdAt DESC').all() as Array<Record<string, unknown>>;
  return res.json(rows.map(mapUserProfile));
});

apiRouter.patch('/students/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid student ID.' });

  const existing = db.prepare('SELECT * FROM users WHERE uid = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'User not found.' });

  const accountStatus =
    req.body?.accountStatus === 'active' || req.body?.accountStatus === 'suspended'
      ? req.body.accountStatus
      : String(existing.accountStatus);
  const adminNotes = req.body?.adminNotes !== undefined ? cleanString(req.body.adminNotes, 1000) : String(existing.adminNotes);

  db.prepare('UPDATE users SET accountStatus = ?, adminNotes = ?, updatedAt = ? WHERE uid = ?').run(
    accountStatus,
    adminNotes,
    nowIso(),
    id
  );

  writeAuditLog(user.uid, user.email, 'STUDENT_UPDATED', 'user', id, `Account status set to ${accountStatus}`);
  const updated = db.prepare('SELECT * FROM users WHERE uid = ?').get(id) as Record<string, unknown>;
  return res.json(mapUserProfile(updated));
});

apiRouter.get('/progress', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM student_progress ORDER BY updatedAt DESC').all() as Array<Record<string, unknown>>;
  return res.json(
    rows.map((r) => ({
      id: String(r.id),
      studentId: String(r.studentId),
      courseId: String(r.courseId || ''),
      completedLessonIds: safeJsonParse<string[]>(r.completedLessonIds, []),
      passedAssessmentIds: safeJsonParse<string[]>(r.passedAssessmentIds, []),
      lastAccessedAt: String(r.lastAccessedAt || ''),
      updatedAt: String(r.updatedAt || ''),
    }))
  );
});

apiRouter.get('/attempts', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM assessment_attempts ORDER BY submittedAt DESC').all() as Array<
    Record<string, unknown>
  >;
  return res.json(
    rows.map((r) => ({
      id: String(r.id),
      studentId: String(r.studentId),
      assessmentId: String(r.assessmentId),
      assessmentTitle: String(r.assessmentTitle || ''),
      submittedAnswers: safeJsonParse<Record<string, string | string[]>>(r.submittedAnswers, {}),
      score: Number(r.score || 0),
      percentage: Number(r.percentage || 0),
      passed: Boolean(r.passed),
      attemptNumber: Number(r.attemptNumber || 1),
      timeTaken: Number(r.timeTaken || 0),
      submittedAt: String(r.submittedAt || ''),
    }))
  );
});

apiRouter.get('/students/:id/progress', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid student ID.' });
  if (id !== user.uid && !user.isAdmin) {
    return res.status(403).json({ error: 'Access denied.' });
  }

  const progRow = db.prepare('SELECT * FROM student_progress WHERE studentId = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  const progress = progRow
    ? {
        id: String(progRow.id),
        studentId: String(progRow.studentId),
        courseId: String(progRow.courseId || ''),
        completedLessonIds: safeJsonParse<string[]>(progRow.completedLessonIds, []),
        passedAssessmentIds: safeJsonParse<string[]>(progRow.passedAssessmentIds, []),
        lastAccessedAt: String(progRow.lastAccessedAt || ''),
        updatedAt: String(progRow.updatedAt || ''),
      }
    : null;

  const attemptsRows = db
    .prepare('SELECT * FROM assessment_attempts WHERE studentId = ? ORDER BY submittedAt DESC')
    .all(id) as Array<Record<string, unknown>>;
  const attempts = attemptsRows.map((r) => ({
    id: String(r.id),
    studentId: String(r.studentId),
    assessmentId: String(r.assessmentId),
    assessmentTitle: String(r.assessmentTitle || ''),
    score: Number(r.score || 0),
    percentage: Number(r.percentage || 0),
    passed: Boolean(r.passed),
    attemptNumber: Number(r.attemptNumber || 1),
    timeTaken: Number(r.timeTaken || 0),
    submittedAt: String(r.submittedAt || ''),
  }));

  const certificates = db
    .prepare('SELECT * FROM certificates WHERE studentId = ? ORDER BY issueDate DESC')
    .all(id);

  return res.json({ progress, attempts, certificates });
});

apiRouter.post('/students/:id/progress', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid student ID.' });
  if (id !== user.uid && !user.isAdmin) {
    return res.status(403).json({ error: 'Access denied.' });
  }

  const existing = db
    .prepare('SELECT completedLessonIds, passedAssessmentIds, courseId FROM student_progress WHERE studentId = ?')
    .get(id) as { completedLessonIds: string; passedAssessmentIds: string; courseId: string } | undefined;

  const incomingLessons = cleanStringArray(req.body?.completedLessonIds, 500, 128);
  const incomingQuizzes = cleanStringArray(req.body?.passedAssessmentIds, 500, 128);

  const mergedLessons = Array.from(
    new Set([...safeJsonParse<string[]>(existing?.completedLessonIds, []), ...incomingLessons])
  ).slice(0, 500);
  const mergedQuizzes = Array.from(
    new Set([...safeJsonParse<string[]>(existing?.passedAssessmentIds, []), ...incomingQuizzes])
  ).slice(0, 500);

  const ts = nowIso();
  db.prepare(
    `INSERT OR REPLACE INTO student_progress (id, studentId, courseId, completedLessonIds, passedAssessmentIds, lastAccessedAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    id,
    cleanString(req.body?.courseId, 128) || existing?.courseId || '',
    JSON.stringify(mergedLessons),
    JSON.stringify(mergedQuizzes),
    ts,
    ts
  );

  return res.json({
    id,
    studentId: id,
    completedLessonIds: mergedLessons,
    passedAssessmentIds: mergedQuizzes,
    updatedAt: ts,
  });
});

// ======================== CERTIFICATES ========================

apiRouter.get('/certificates', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  if (user.isAdmin && req.query.scope === 'all') {
    return res.json(db.prepare('SELECT * FROM certificates ORDER BY issueDate DESC').all());
  }
  return res.json(db.prepare('SELECT * FROM certificates WHERE studentId = ? ORDER BY issueDate DESC').all(user.uid));
});

apiRouter.patch('/certificates/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid certificate ID.' });

  const verificationStatus = req.body?.verificationStatus === 'revoked' ? 'revoked' : 'verified';
  const result = db
    .prepare('UPDATE certificates SET verificationStatus = ? WHERE certificateId = ? OR id = ?')
    .run(verificationStatus, id, id);
  if (result.changes === 0) return res.status(404).json({ error: 'Certificate not found.' });

  writeAuditLog(user.uid, user.email, 'CERTIFICATE_STATUS_CHANGED', 'certificate', id, `Status set to ${verificationStatus}`);
  return res.json(db.prepare('SELECT * FROM certificates WHERE certificateId = ? OR id = ?').get(id, id));
});

apiRouter.get('/certificates/verify/:certificateId', (req, res: Response) => {
  const { certificateId } = req.params;
  if (!isValidId(certificateId)) return res.status(400).json({ error: 'Invalid certificate identifier.' });

  const verification = db.prepare('SELECT * FROM certificates WHERE certificateId = ?').get(certificateId) as
    | {
        certificateId: string;
        studentName: string;
        courseTitle: string;
        score: number;
        issueDate: string;
        verificationStatus: string;
      }
    | undefined;

  if (!verification) {
    return res.status(404).json({ valid: false, error: 'Certificate not found in ISOSENTINEL registry.' });
  }

  return res.json({
    valid: verification.verificationStatus === 'verified',
    certificateId: verification.certificateId,
    studentName: verification.studentName,
    courseTitle: verification.courseTitle,
    score: verification.score,
    issueDate: verification.issueDate,
    verificationStatus: verification.verificationStatus,
  });
});

// ======================== LOCAL FILE UPLOADS & MEDIA ========================

apiRouter.get('/media', requireAdmin, (_req: AuthedRequest, res: Response) => {
  return res.json(db.prepare('SELECT * FROM media ORDER BY createdAt DESC').all());
});

apiRouter.post(
  '/media/upload',
  requireAdmin,
  uploadMiddleware.single('file'),
  (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'No file uploaded.' });
    }

    const folder = cleanString(req.body?.folder, 40) || 'cms-media';
    if (!['cms-media', 'lesson-docs', 'course-assets', 'videos'].includes(folder)) {
      return res.status(400).json({ error: 'Invalid upload folder.' });
    }

    const mime = file.mimetype || 'application/octet-stream';
    if (folder === 'videos') {
      if (!ALLOWED_VIDEO_MIME.has(mime)) {
        return res.status(400).json({ error: 'Only MP4, WebM, OGG, or MOV videos are allowed.' });
      }
      if (file.size > 150 * 1024 * 1024) {
        return res.status(400).json({ error: 'Video exceeds 150 MB limit.' });
      }
    } else if (folder === 'lesson-docs') {
      if (!ALLOWED_DOC_MIME.has(mime) && !ALLOWED_IMAGE_MIME.has(mime)) {
        return res.status(400).json({ error: 'Unsupported document format.' });
      }
      if (file.size > 25 * 1024 * 1024) {
        return res.status(400).json({ error: 'Document exceeds 25 MB limit.' });
      }
    } else {
      if (!ALLOWED_IMAGE_MIME.has(mime)) {
        return res.status(400).json({ error: 'Only PNG, JPG, WEBP, or GIF images are allowed.' });
      }
      if (file.size > 10 * 1024 * 1024) {
        return res.status(400).json({ error: 'Image exceeds 10 MB limit.' });
      }
    }

    const id = genId('med');
    const safeName = (path.basename(file.originalname) || 'file')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 120);
    const relativePath = `${folder}/${id}_${safeName}`;
    const targetPath = resolveSafeUploadPath(relativePath);
    if (!targetPath) {
      return res.status(400).json({ error: 'Invalid target storage path.' });
    }

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, file.buffer);

    const downloadURL = `/uploads/${relativePath}`;
    const ts = nowIso();

    db.prepare(
      `INSERT INTO media (id, fileName, originalName, storagePath, downloadURL, mimeType, size, folder, uploadedBy, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, safeName, file.originalname, relativePath, downloadURL, mime, file.size, folder, user.uid, ts);

    writeAuditLog(user.uid, user.email, 'MEDIA_UPLOADED', 'media', id, `Uploaded "${safeName}" to ${folder}`);
    return res.status(201).json(db.prepare('SELECT * FROM media WHERE id = ?').get(id));
  }
);

apiRouter.delete('/media/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid media ID.' });

  const item = db.prepare('SELECT * FROM media WHERE id = ?').get(id) as
    | { id: string; storagePath: string }
    | undefined;
  if (!item) return res.status(404).json({ error: 'Media item not found.' });

  if (item.storagePath) {
    const resolved = resolveSafeUploadPath(item.storagePath);
    if (resolved && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  }

  db.prepare('DELETE FROM media WHERE id = ?').run(id);
  writeAuditLog(user.uid, user.email, 'MEDIA_DELETED', 'media', id, 'Deleted uploaded file and metadata');
  return res.json({ deleted: true, id });
});

// ======================== CONTACT MESSAGES ========================

apiRouter.get('/contact', requireAdmin, (_req: AuthedRequest, res: Response) => {
  return res.json(db.prepare('SELECT * FROM contact_messages ORDER BY createdAt DESC').all());
});

apiRouter.post('/contact', rateLimit({ windowMs: 60000, max: 5, keyPrefix: 'contact' }), (req, res: Response) => {
  const name = cleanString(req.body?.name, 120);
  const email = cleanString(req.body?.email, 254);
  const subject = cleanString(req.body?.subject, 160) || 'General Inquiry';
  const message = cleanString(req.body?.message, 2000);

  if (!name || !isValidEmail(email) || message.length < 5) {
    return res.status(400).json({
      error: 'Please provide a valid name, email address, and message (at least 5 characters).',
    });
  }

  const id = genId('msg');
  db.prepare(
    `INSERT INTO contact_messages (id, name, email, subject, message, status, createdAt)
     VALUES (?, ?, ?, ?, ?, 'unread', ?)`
  ).run(id, name, email, subject, message, nowIso());

  return res.status(201).json({
    saved: true,
    id,
    message: 'Your inquiry has been stored securely in the ISOSENTINEL command queue.',
  });
});

apiRouter.patch('/contact/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid message ID.' });
  const status = ['unread', 'read', 'resolved'].includes(req.body?.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ error: 'Invalid status.' });

  db.prepare('UPDATE contact_messages SET status = ? WHERE id = ?').run(status, id);
  return res.json({ updated: true, id, status });
});

apiRouter.delete('/contact/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid message ID.' });
  db.prepare('DELETE FROM contact_messages WHERE id = ?').run(id);
  return res.json({ deleted: true, id });
});

// ======================== NOTIFICATIONS, LOGS, SETTINGS, ADMINS ========================

apiRouter.get('/notifications', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  if (user.isAdmin && req.query.scope === 'all') {
    const rows = db.prepare('SELECT * FROM notifications ORDER BY createdAt DESC').all() as Array<Record<string, unknown>>;
    return res.json(rows.map((r) => ({ ...r, read: Boolean(r.read) })));
  }
  const rows = db
    .prepare("SELECT * FROM notifications WHERE recipientId = ? OR recipientId = 'all' ORDER BY createdAt DESC")
    .all(user.uid) as Array<Record<string, unknown>>;
  return res.json(rows.map((r) => ({ ...r, read: Boolean(r.read) })));
});

apiRouter.post('/notifications', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const recipientId = cleanString(req.body?.recipientId, 128) || 'all';
  const title = cleanString(req.body?.title, 160);
  const message = cleanString(req.body?.message, 2000);
  const type = ['info', 'success', 'warning', 'security'].includes(req.body?.type) ? req.body.type : 'info';

  if (!title || !message) return res.status(400).json({ error: 'Title and message are required.' });

  const id = genId('ntf');
  db.prepare(
    `INSERT INTO notifications (id, recipientId, title, message, type, read, createdAt)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(id, recipientId, title, message, type, nowIso());

  writeAuditLog(user.uid, user.email, 'NOTIFICATION_SENT', 'notification', id, `Sent "${title}" to ${recipientId}`);
  const created = db.prepare('SELECT * FROM notifications WHERE id = ?').get(id) as Record<string, unknown>;
  return res.status(201).json({ ...created, read: Boolean(created.read) });
});

apiRouter.patch('/notifications/:id/read', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: 'Invalid notification ID.' });
  const existing = db.prepare('SELECT recipientId FROM notifications WHERE id = ?').get(id) as
    | { recipientId: string }
    | undefined;
  if (!existing) return res.status(404).json({ error: 'Notification not found.' });
  if (existing.recipientId !== user.uid && existing.recipientId !== 'all' && !user.isAdmin) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  db.prepare('UPDATE notifications SET read = 1 WHERE id = ?').run(id);
  return res.json({ read: true, id });
});

apiRouter.get('/logs', requireAdmin, (_req: AuthedRequest, res: Response) => {
  return res.json(db.prepare('SELECT * FROM activity_logs ORDER BY createdAt DESC LIMIT 500').all());
});

apiRouter.get('/settings/public', (_req, res: Response) => {
  return res.json(getSiteSettingsObj());
});

apiRouter.put('/settings/public', requireAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const current = getSiteSettingsObj();
  const next = {
    platformName: cleanString(req.body?.platformName, 120) || current.platformName,
    tagline: cleanString(req.body?.tagline, 200) || current.tagline,
    heroHeading: cleanString(req.body?.heroHeading, 240) || current.heroHeading,
    heroSubheading: cleanString(req.body?.heroSubheading, 1000) || current.heroSubheading,
    contactEmail: cleanString(req.body?.contactEmail, 254) || current.contactEmail,
    contactWhatsApp: cleanString(req.body?.contactWhatsApp, 60) || current.contactWhatsApp,
    headquarters: cleanString(req.body?.headquarters, 160) || current.headquarters,
    marqueeText: cleanString(req.body?.marqueeText, 300) || current.marqueeText,
    maintenanceMode: Boolean(req.body?.maintenanceMode),
    allowStudentRegistration: req.body?.allowStudentRegistration !== false,
    defaultPassingScore: Math.min(100, Math.max(1, Number(req.body?.defaultPassingScore ?? current.defaultPassingScore) || 70)),
    certificateIssuerTitle: cleanString(req.body?.certificateIssuerTitle, 160) || current.certificateIssuerTitle,
  };
  const ts = nowIso();
  db.prepare('INSERT OR REPLACE INTO site_settings (id, data, updatedAt) VALUES (?, ?, ?)').run(
    'public',
    JSON.stringify(next),
    ts
  );
  writeAuditLog(user.uid, user.email, 'SETTINGS_UPDATED', 'settings', 'public', 'Updated academy platform settings.');
  return res.json({ ...next, updatedAt: ts });
});

apiRouter.get('/admins', requireAdmin, (_req: AuthedRequest, res: Response) => {
  return res.json(db.prepare('SELECT * FROM admins ORDER BY createdAt DESC').all());
});

apiRouter.post('/admins', requireAdmin, (req: AuthedRequest, res: Response) => {
  const actor = req.authUser!;
  const email = cleanString(req.body?.email, 254).toLowerCase();
  const fullName = cleanString(req.body?.fullName, 120);
  const role = ['admin', 'instructor', 'content_editor'].includes(req.body?.role) ? req.body.role : 'instructor';
  const status = req.body?.status === 'revoked' ? 'revoked' : 'active';
  const rawUid = cleanString(req.body?.uid, 128);
  const initialPassword = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !fullName) {
    return res.status(400).json({ error: 'Valid email and full name are required.' });
  }

  let targetUser = (rawUid
    ? db.prepare('SELECT * FROM users WHERE uid = ?').get(rawUid)
    : db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email)) as Record<string, unknown> | undefined;

  const ts = nowIso();
  if (!targetUser) {
    if (initialPassword.length < 8) {
      return res.status(400).json({
        error: 'No existing account matches that email. Provide an initial password (8+ chars) to create the team account.',
      });
    }
    const newUid = rawUid && isValidId(rawUid) ? rawUid : genId('adm');
    db.prepare(
      `INSERT INTO users (uid, fullName, email, passwordHash, photoURL, role, accountStatus, bio, adminNotes, enrolledCourseIds, createdAt, updatedAt, lastLoginAt)
       VALUES (?, ?, ?, ?, '', ?, 'active', '', '', '[]', ?, ?, ?)`
    ).run(newUid, fullName, email, hashPassword(initialPassword), role, ts, ts, ts);
    targetUser = db.prepare('SELECT * FROM users WHERE uid = ?').get(newUid) as Record<string, unknown>;
  }

  const targetUid = String(targetUser.uid);
  db.prepare('UPDATE users SET role = ?, updatedAt = ? WHERE uid = ?').run(role, ts, targetUid);

  const existingAdmin = db.prepare('SELECT createdAt FROM admins WHERE uid = ?').get(targetUid) as
    | { createdAt: string }
    | undefined;
  db.prepare(
    `INSERT OR REPLACE INTO admins (uid, email, fullName, role, status, createdBy, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(targetUid, email, fullName, role, status, actor.uid, existingAdmin?.createdAt || ts, ts);

  writeAuditLog(actor.uid, actor.email, 'ADMIN_MEMBER_SAVED', 'admin', targetUid, `Updated admin role (${role}) for ${email}`);
  return res.status(201).json(db.prepare('SELECT * FROM admins WHERE uid = ?').get(targetUid));
});

apiRouter.delete('/admins/:uid', requireAdmin, (req: AuthedRequest, res: Response) => {
  const actor = req.authUser!;
  const { uid } = req.params;
  if (!isValidId(uid)) return res.status(400).json({ error: 'Invalid admin UID.' });
  if (uid === actor.uid) {
    return res.status(400).json({ error: 'You cannot revoke your own active administrator session.' });
  }

  db.prepare('DELETE FROM admins WHERE uid = ?').run(uid);
  db.prepare("UPDATE users SET role = 'student', updatedAt = ? WHERE uid = ?").run(nowIso(), uid);
  writeAuditLog(actor.uid, actor.email, 'ADMIN_MEMBER_REMOVED', 'admin', uid, 'Revoked admin access');
  return res.json({ deleted: true, uid });
});

// Keep DATA_DIR & UPLOADS_ROOT referenced cleanly
void DATA_DIR;
void UPLOADS_ROOT;
