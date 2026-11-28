import {
  ActivityLog,
  AdminRecord,
  AppNotification,
  AppSettings,
  Assessment,
  AssessmentAttempt,
  AssessmentQuestionAdmin,
  Category,
  CertificateRecord,
  ContactMessage,
  Course,
  Lesson,
  MediaItem,
  StorageFolder,
  StudentProgressRecord,
  UserProfile,
  VideoItem,
} from '../types/lms';

export const DEFAULT_SITE_SETTINGS: AppSettings = {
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

// Kept strictly in React/JS memory (never localStorage/sessionStorage); HttpOnly cookie handles reload persistence.
let inMemoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export function notifyContentUpdated(): void {
  window.dispatchEvent(new Event('lms-content-updated'));
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit & { requireAuthToken?: boolean } = {}
): Promise<T> {
  const { requireAuthToken = true, headers, ...rest } = options;
  const hdrs: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'ISOSENTINEL',
    ...((headers as Record<string, string>) || {}),
  };

  if (requireAuthToken && inMemoryAuthToken) {
    hdrs.Authorization = `Bearer ${inMemoryAuthToken}`;
  }

  const res = await fetch(path, {
    credentials: 'include',
    ...rest,
    headers: hdrs,
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text || 'Unexpected server response.' };
  }

  if (!res.ok) {
    throw new Error(String(json.error || `Request failed with status ${res.status}`));
  }

  return json as T;
}

// ==================== LOCAL UPLOAD & MEDIA ====================

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const ALLOWED_DOC_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/zip',
];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg'];

export function validateUploadFile(file: File, folder: StorageFolder): string | null {
  if (!file) return 'No file selected.';
  const maxImage = 10 * 1024 * 1024;
  const maxDoc = 25 * 1024 * 1024;
  const maxVideo = 150 * 1024 * 1024;

  if (folder === 'videos') {
    if (!ALLOWED_VIDEO_TYPES.includes(file.type)) {
      return 'Only MP4, WebM, OGG, or MOV video files are allowed.';
    }
    if (file.size > maxVideo) return 'Video exceeds 150 MB limit.';
    return null;
  }

  if (folder === 'lesson-docs') {
    if (![...ALLOWED_DOC_TYPES, ...ALLOWED_IMAGE_TYPES].includes(file.type)) {
      return 'Unsupported document format. Allowed: PDF, DOCX, TXT, MD, CSV, ZIP, or images.';
    }
    if (file.size > maxDoc) return 'Document exceeds 25 MB limit.';
    return null;
  }

  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Only PNG, JPG, WEBP, or GIF images are allowed.';
  }
  if (file.size > maxImage) return 'Image exceeds 10 MB limit.';
  return null;
}

export async function uploadFileToStorage(
  file: File,
  folder: StorageFolder,
  onProgress?: (pct: number) => void
): Promise<MediaItem> {
  const err = validateUploadFile(file, folder);
  if (err) throw new Error(err);

  const formData = new FormData();
  formData.append('folder', folder);
  formData.append('file', file);

  return new Promise<MediaItem>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload', true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-Requested-With', 'ISOSENTINEL');
    if (inMemoryAuthToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${inMemoryAuthToken}`);
    }

    xhr.upload.onprogress = (ev) => {
      if (onProgress && ev.lengthComputable && ev.total > 0) {
        onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as MediaItem);
        } else {
          reject(new Error(parsed.error || `Upload failed with status ${xhr.status}`));
        }
      } catch {
        reject(new Error('Unexpected upload response from server.'));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file.'));
    xhr.send(formData);
  });
}

export async function deleteMediaRecord(item: MediaItem): Promise<void> {
  await apiRequest(`/api/media/${item.id}`, { method: 'DELETE' });
}

// ==================== CONTENT FETCH & POLLING SUBSCRIPTIONS ====================

function createPollingSubscription<T>(
  fetcher: () => Promise<T>,
  onData: (data: T) => void,
  onError?: (err: Error) => void,
  intervalMs = 30000
): () => void {
  let active = true;

  const run = async () => {
    try {
      const data = await fetcher();
      if (active) onData(data);
    } catch (err) {
      if (active && onError) {
        onError(err instanceof Error ? err : new Error('Failed to load content.'));
      }
    }
  };

  void run();
  const handleEvent = () => {
    void run();
  };
  window.addEventListener('lms-content-updated', handleEvent);
  const timer = window.setInterval(() => {
    void run();
  }, intervalMs);

  return () => {
    active = false;
    window.removeEventListener('lms-content-updated', handleEvent);
    window.clearInterval(timer);
  };
}

export function subscribePublicSettings(onData: (settings: AppSettings) => void): () => void {
  return createPollingSubscription(
    () =>
      apiRequest<AppSettings>('/api/settings/public', { requireAuthToken: false })
        .then((s) => ({ ...DEFAULT_SITE_SETTINGS, ...s }))
        .catch(() => DEFAULT_SITE_SETTINGS),
    onData
  );
}

export function subscribeCategories(
  includeAll: boolean,
  onData: (items: Category[]) => void,
  onError?: (err: Error) => void
): () => void {
  const qs = includeAll ? '?scope=all' : '';
  return createPollingSubscription(
    () => apiRequest<Category[]>(`/api/categories${qs}`, { requireAuthToken: includeAll }),
    onData,
    onError
  );
}

export function subscribeCourses(
  includeAll: boolean,
  onData: (items: Course[]) => void,
  onError?: (err: Error) => void
): () => void {
  const qs = includeAll ? '?scope=all' : '';
  return createPollingSubscription(
    () => apiRequest<Course[]>(`/api/courses${qs}`, { requireAuthToken: includeAll }),
    onData,
    onError
  );
}

export function subscribeLessons(
  includeAll: boolean,
  onData: (items: Lesson[]) => void,
  onError?: (err: Error) => void
): () => void {
  const qs = includeAll ? '?scope=all' : '';
  return createPollingSubscription(
    () => apiRequest<Lesson[]>(`/api/lessons${qs}`, { requireAuthToken: includeAll }),
    onData,
    onError
  );
}

export function subscribeVideos(
  includeAll: boolean,
  onData: (items: VideoItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  const qs = includeAll ? '?scope=all' : '';
  return createPollingSubscription(
    () => apiRequest<VideoItem[]>(`/api/videos${qs}`, { requireAuthToken: includeAll }),
    onData,
    onError
  );
}

export function subscribeAssessments(
  includeAll: boolean,
  onData: (items: Assessment[]) => void,
  onError?: (err: Error) => void
): () => void {
  const qs = includeAll ? '?scope=all' : '';
  return createPollingSubscription(
    () => apiRequest<Assessment[]>(`/api/assessments${qs}`, { requireAuthToken: includeAll }),
    onData,
    onError
  );
}

// ==================== ADMIN CRUD VIA BACKEND API ====================

export async function saveCategory(payload: Partial<Category>, isNew: boolean): Promise<Category> {
  const res = isNew
    ? await apiRequest<Category>('/api/categories', { method: 'POST', body: JSON.stringify(payload) })
    : await apiRequest<Category>(`/api/categories/${payload.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
  notifyContentUpdated();
  return res;
}

export async function deleteCategorySafe(id: string, reassignTo?: string): Promise<void> {
  const qs = reassignTo ? `?reassignTo=${encodeURIComponent(reassignTo)}` : '';
  await apiRequest(`/api/categories/${id}${qs}`, { method: 'DELETE' });
  notifyContentUpdated();
}

export async function saveCourse(payload: Partial<Course>, isNew: boolean): Promise<Course> {
  const res = isNew
    ? await apiRequest<Course>('/api/courses', { method: 'POST', body: JSON.stringify(payload) })
    : await apiRequest<Course>(`/api/courses/${payload.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
  notifyContentUpdated();
  return res;
}

export async function deleteCourse(id: string): Promise<void> {
  await apiRequest(`/api/courses/${id}`, { method: 'DELETE' });
  notifyContentUpdated();
}

export async function saveLesson(payload: Partial<Lesson>, isNew: boolean): Promise<Lesson> {
  const res = isNew
    ? await apiRequest<Lesson>('/api/lessons', { method: 'POST', body: JSON.stringify(payload) })
    : await apiRequest<Lesson>(`/api/lessons/${payload.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
  notifyContentUpdated();
  return res;
}

export async function deleteLessonRecord(id: string): Promise<void> {
  await apiRequest(`/api/lessons/${id}`, { method: 'DELETE' });
  notifyContentUpdated();
}

export async function saveVideo(payload: Partial<VideoItem>, isNew: boolean): Promise<VideoItem> {
  const res = isNew
    ? await apiRequest<VideoItem>('/api/videos', { method: 'POST', body: JSON.stringify(payload) })
    : await apiRequest<VideoItem>(`/api/videos/${payload.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
  notifyContentUpdated();
  return res;
}

export async function deleteVideo(id: string): Promise<void> {
  await apiRequest(`/api/videos/${id}`, { method: 'DELETE' });
  notifyContentUpdated();
}

export async function saveAssessmentWithQuestions(
  assessment: Partial<Assessment>,
  questions: Array<Partial<AssessmentQuestionAdmin>>
): Promise<Assessment> {
  const res = await apiRequest<Assessment>('/api/assessments', {
    method: 'POST',
    body: JSON.stringify({ ...assessment, questions }),
  });
  notifyContentUpdated();
  return res;
}

export async function deleteAssessment(id: string): Promise<void> {
  await apiRequest(`/api/assessments/${id}`, { method: 'DELETE' });
  notifyContentUpdated();
}

// ==================== ADMIN OPERATIONAL FETCHERS ====================

export async function fetchAllMedia(): Promise<MediaItem[]> {
  return apiRequest<MediaItem[]>('/api/media');
}

export async function fetchAllUsers(): Promise<UserProfile[]> {
  return apiRequest<UserProfile[]>('/api/students');
}

export async function updateStudentAccount(uid: string, updates: Partial<UserProfile>): Promise<void> {
  await apiRequest(`/api/students/${uid}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function fetchAllStudentProgress(): Promise<StudentProgressRecord[]> {
  return apiRequest<StudentProgressRecord[]>('/api/progress');
}

export async function fetchAllAttempts(): Promise<AssessmentAttempt[]> {
  return apiRequest<AssessmentAttempt[]>('/api/attempts');
}

export async function fetchAllCertificates(): Promise<CertificateRecord[]> {
  return apiRequest<CertificateRecord[]>('/api/certificates?scope=all');
}

export async function updateCertificateStatus(
  certificateId: string,
  verificationStatus: 'verified' | 'revoked'
): Promise<void> {
  await apiRequest(`/api/certificates/${certificateId}`, {
    method: 'PATCH',
    body: JSON.stringify({ verificationStatus }),
  });
}

export async function fetchContactMessages(): Promise<ContactMessage[]> {
  return apiRequest<ContactMessage[]>('/api/contact');
}

export async function updateContactMessageStatus(id: string, status: 'unread' | 'read' | 'resolved'): Promise<void> {
  await apiRequest(`/api/contact/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function deleteContactMessage(id: string): Promise<void> {
  await apiRequest(`/api/contact/${id}`, { method: 'DELETE' });
}

export async function fetchNotifications(uid?: string): Promise<AppNotification[]> {
  const qs = uid ? '' : '?scope=all';
  return apiRequest<AppNotification[]>(`/api/notifications${qs}`);
}

export async function sendNotification(payload: {
  recipientId: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'security';
}): Promise<void> {
  await apiRequest('/api/notifications', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function markNotificationRead(id: string): Promise<void> {
  await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
}

export async function fetchActivityLogs(): Promise<ActivityLog[]> {
  return apiRequest<ActivityLog[]>('/api/logs');
}

export async function savePublicSettings(settings: AppSettings): Promise<void> {
  await apiRequest('/api/settings/public', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
  notifyContentUpdated();
}

export async function fetchAdmins(): Promise<AdminRecord[]> {
  return apiRequest<AdminRecord[]>('/api/admins');
}

export async function saveAdminMember(record: {
  uid?: string;
  email: string;
  fullName: string;
  password?: string;
  role: 'admin' | 'instructor' | 'content_editor';
  status: 'active' | 'revoked';
}): Promise<void> {
  await apiRequest('/api/admins', {
    method: 'POST',
    body: JSON.stringify(record),
  });
}

export async function removeAdminMember(uid: string): Promise<void> {
  await apiRequest(`/api/admins/${uid}`, { method: 'DELETE' });
}

export async function enrollInCourse(courseId: string): Promise<void> {
  await apiRequest(`/api/courses/${courseId}/enroll`, { method: 'POST' });
}
