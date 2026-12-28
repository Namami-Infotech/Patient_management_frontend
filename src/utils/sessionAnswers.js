import { API_BASE } from '../services/api';

/**
 * Shared helpers for detecting, extracting, and probing therapy assessment answers and recordings.
 */
export function getSessionAppointmentId(r) {
  return r?.appointment_id ?? r?.appointmentId ?? r?.id;
}

export function getRowRecording(r, answersAvailability) {
  const apptId = getSessionAppointmentId(r);
  return extractRecordingInfo(r) || (apptId ? answersAvailability?.[apptId]?.recording : null) || null;
}

export function normalizeAudioUrl(rawUrl) {
  const value = String(rawUrl || '').trim();
  if (!value) return '';
  if (/^(https?:|blob:|data:)/i.test(value)) return value;

  const path = value.startsWith('/') ? value : `/${value}`;
  if (/^https?:/i.test(API_BASE)) {
    const cleanApiBase = API_BASE.replace(/\/+$/, '');
    if (path.startsWith('/api/')) {
      return `${cleanApiBase}${path.slice(4)}`;
    }
    if (path.startsWith('/api') && (path.length === 4 || path[4] === '?')) {
      return `${cleanApiBase}${path.slice(4)}`;
    }
    const baseWithoutApi = cleanApiBase.replace(/\/api$/i, '');
    return `${baseWithoutApi}${path}`;
  }
  return path;
}

export function extractRecordingInfo(source) {
  if (!source) return null;

  const pickFromObj = (obj) => {
    if (!obj) return null;
    const rec = obj.recording;
    if (typeof rec === 'string') {
      const url = normalizeAudioUrl(rec);
      return url ? { url, filename: '', size: 0, uploaded: true } : null;
    }

    const rawUrl =
      rec?.fullUrl ||
      rec?.url ||
      rec?.audioUrl ||
      rec?.audio_url ||
      rec?.fileUrl ||
      rec?.file_url ||
      rec?.path ||
      obj.recordingFullUrl ||
      obj.recording_full_url ||
      obj.recordingUrl ||
      obj.recording_url ||
      obj.audioUrl ||
      obj.audio_url ||
      '';

    const url = normalizeAudioUrl(rawUrl);
    if (!url) return null;

    return {
      url,
      filename: rec?.filename || rec?.fileName || rec?.name || obj.recordingFilename || '',
      size: rec?.size || 0,
      uploaded: rec?.uploaded !== false
    };
  };

  const direct = pickFromObj(source);
  if (direct) return direct;

  if (Array.isArray(source.submissions)) {
    for (const sub of source.submissions) {
      const subRec = pickFromObj(sub);
      if (subRec) return subRec;
    }
  }

  return null;
}

export function hasExplicitPositiveAnswerFlag(r) {
  return Boolean(
    r.hasAnswers === true ||
      r.has_answers === true ||
      Number(r.has_answers) === 1 ||
      r.hasAssessment === true ||
      r.has_assessment === true ||
      Number(r.has_assessment) === 1 ||
      r.isRated === true ||
      r.is_rated === true ||
      Number(r.is_rated) === 1 ||
      r.hasRecording === true ||
      r.has_recording === true ||
      Number(r.has_recording) === 1 ||
      Boolean(r.submissionId || r.submission_id) ||
      Number(r.ratedCount ?? r.rated_count ?? 0) > 0 ||
      Boolean(extractRecordingInfo(r))
  );
}

export async function probeAnswersAvailability(sessions, fetchSessionAnswers) {
  const toProbe = (sessions || []).filter((r) => {
    const status = String(r.status || '').toLowerCase();
    return (status === 'completed' || status === 'visited') && Boolean(getSessionAppointmentId(r));
  });
  if (toProbe.length === 0) return {};

  const results = await Promise.allSettled(
    toProbe.map(async (r) => {
      const apptId = getSessionAppointmentId(r);
      const ans = await fetchSessionAnswers(apptId);
      const recording = extractRecordingInfo(ans);
      const hasAns = Boolean(
        ans &&
          (Number(ans.ratedCount || 0) > 0 ||
            (Array.isArray(ans.questions) && ans.questions.length > 0) ||
            (Array.isArray(ans.submissions) && ans.submissions.length > 0) ||
            Boolean(recording))
      );
      return { apptId, hasAns, recording };
    })
  );

  const nextMap = {};
  results.forEach((result, idx) => {
    const apptId = getSessionAppointmentId(toProbe[idx]);
    if (result.status === 'fulfilled') {
      nextMap[apptId] = {
        hasAns: result.value.hasAns,
        recording: result.value.recording
      };
    } else {
      nextMap[apptId] = { hasAns: false, recording: null };
    }
  });
  return nextMap;
}
