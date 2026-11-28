import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/lmsService';
import { CertificateRecord, StudentProgressRecord } from '../types/lms';

export interface CertificateData {
  id: string;
  certificateId: string;
  topicTitle: string;
  score: number;
  dateIssued: string;
  userName: string;
}

export interface UserProgressStat {
  completedNotes: string[];
  passedQuizzes: string[];
  certificatesEarned: CertificateData[];
  name?: string;
}

const STORAGE_KEY = 'cyber_sentinel_progress_v2';
const DEVICE_ID_KEY = 'cyber_sentinel_device_id';

export const getDeviceId = () => {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = 'user_' + Math.random().toString(36).substring(2, 11);
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
};

const getRawProgress = (): UserProgressStat => {
  const data = localStorage.getItem(STORAGE_KEY);
  if (!data) {
    const initial: UserProgressStat = {
      completedNotes: [],
      passedQuizzes: [],
      certificatesEarned: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
  try {
    return JSON.parse(data);
  } catch {
    return { completedNotes: [], passedQuizzes: [], certificatesEarned: [] };
  }
};

const saveLocalProgress = (progress: UserProgressStat) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  window.dispatchEvent(new Event('storage-update'));
};

async function syncProgressToServer(uid: string | null, completedNotes: string[], passedQuizzes: string[]) {
  if (!uid) return;
  try {
    await apiRequest(`/api/students/${uid}/progress`, {
      method: 'POST',
      body: JSON.stringify({
        completedLessonIds: Array.from(new Set(completedNotes)).slice(0, 500),
        passedAssessmentIds: Array.from(new Set(passedQuizzes)).slice(0, 500),
      }),
    });
  } catch {
    // Keep local state resilient if offline
  }
}

export const getProgress = async (): Promise<UserProgressStat> => {
  return getRawProgress();
};

export const markNoteComplete = async (noteId: string, uid?: string | null) => {
  const p = getRawProgress();
  if (!p.completedNotes.includes(noteId)) {
    p.completedNotes.push(noteId);
    saveLocalProgress(p);
  }
  if (uid) {
    await syncProgressToServer(uid, p.completedNotes, p.passedQuizzes);
  }
};

export const markQuizPassed = async (noteId: string, uid?: string | null) => {
  const p = getRawProgress();
  if (!p.passedQuizzes.includes(noteId)) {
    p.passedQuizzes.push(noteId);
    saveLocalProgress(p);
  }
  if (uid) {
    await syncProgressToServer(uid, p.completedNotes, p.passedQuizzes);
  }
};

export const markCertificateEarned = async (certData: CertificateData) => {
  const p = getRawProgress();
  if (!p.certificatesEarned.find((c) => c.certificateId === certData.certificateId)) {
    p.certificatesEarned.push(certData);
    saveLocalProgress(p);
  }
};

export const updateUserName = async (name: string) => {
  const p = getRawProgress();
  p.name = name;
  saveLocalProgress(p);
};

export const useProgress = () => {
  const { user } = useAuth();
  const [progress, setProgress] = useState<UserProgressStat>(getRawProgress());
  const uid = user?.uid || null;

  useEffect(() => {
    const handleUpdate = () => {
      setProgress(getRawProgress());
    };
    window.addEventListener('storage-update', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    let active = true;
    const syncRemote = async () => {
      if (!uid) return;
      try {
        const local = getRawProgress();
        await syncProgressToServer(uid, local.completedNotes, local.passedQuizzes);
        const res = await apiRequest<{
          progress: StudentProgressRecord | null;
          certificates: CertificateRecord[];
        }>(`/api/students/${uid}/progress`);
        if (!active) return;

        const remoteCerts: CertificateData[] = (res.certificates || [])
          .filter((c) => c.verificationStatus !== 'revoked')
          .map((c) => ({
            id: c.id,
            certificateId: c.certificateId,
            topicTitle: c.courseTitle || 'Assessment Credential',
            score: Number(c.score || 0),
            dateIssued: c.issueDate || new Date().toISOString(),
            userName: c.studentName || 'Security Professional',
          }));

        setProgress((prev) => ({
          ...prev,
          completedNotes: Array.from(
            new Set([...(res.progress?.completedLessonIds || []), ...prev.completedNotes])
          ),
          passedQuizzes: Array.from(
            new Set([...(res.progress?.passedAssessmentIds || []), ...prev.passedQuizzes])
          ),
          certificatesEarned: remoteCerts.length > 0 ? remoteCerts : prev.certificatesEarned,
        }));
      } catch {
        // Fallback cleanly to local progress
      }
    };

    void syncRemote();

    return () => {
      active = false;
      window.removeEventListener('storage-update', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [uid]);

  return { ...progress, userId: uid || getDeviceId() };
};
