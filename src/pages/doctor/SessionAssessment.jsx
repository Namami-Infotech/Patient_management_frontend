import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  ShieldAlert
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import StatusBadge from '../../components/StatusBadge';
import { formatBookedDateTime, formatReadableDate, formatTime12h } from '../../utils/time';

const RATINGS_STORAGE_KEY = 'hms_session_ratings';

function loadStoredRatings() {
  try {
    return JSON.parse(localStorage.getItem(RATINGS_STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function resolvePatientUserId(session, patientInfo, fallbackUserId) {
  const direct =
    session?.patient_user_id ??
    session?.user_id ??
    session?.patientUserId ??
    patientInfo?.user_id ??
    patientInfo?.userId;
  if (direct) return Number(direct);

  const codeMatch = String(session?.patient_code || patientInfo?.patient_code || '').match(/(\d+)$/);
  if (codeMatch) return Number(codeMatch[1]);

  return Number(session?.patient_id ?? fallbackUserId);
}

export default function SessionAssessmentPage({ backTo = '/doctor/opd' }) {
  const { user } = useAuth();
  const { sessionId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const stateSession = location.state?.session || null;
  const initialSession =
    stateSession && String(stateSession.id) === String(sessionId) ? stateSession : null;

  const [session, setSession] = useState(initialSession);
  const [patients, setPatients] = useState([]);
  const [loadingSession, setLoadingSession] = useState(!initialSession);

  const [questionData, setQuestionData] = useState(null);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [submittingRatings, setSubmittingRatings] = useState(false);
  const [assessmentNotes, setAssessmentNotes] = useState('');

  const [ratingsBySession, setRatingsBySession] = useState(loadStoredRatings);
  const questionReqRef = useRef(0);

  useEffect(() => {
    let active = true;
    if (!initialSession) {
      setLoadingSession(true);
    }

    api
      .getDoctorOverview()
      .then((res) => {
        if (!active) return;
        const allSessions = res.sessions || [];
        const matched = allSessions.find((s) => String(s.id) === String(sessionId)) || null;
        if (matched) {
          setSession(matched);
        } else if (!initialSession) {
          setError('Session not found.');
        }
        setPatients(res.patients || []);
      })
      .catch((err) => {
        if (active && !initialSession) {
          setError(err.message || 'Failed to load session details.');
        }
      })
      .finally(() => {
        if (active) setLoadingSession(false);
      });

    return () => {
      active = false;
    };
  }, [sessionId]);

  const therapyName = session?.therapy_name || '';

  useEffect(() => {
    if (!therapyName) return;
    const reqId = ++questionReqRef.current;
    setLoadingQuestions(true);
    setError('');

    api
      .getTherapyQuestions(therapyName)
      .then((res) => {
        if (questionReqRef.current !== reqId) return;
        setQuestionData(res);
      })
      .catch((err) => {
        if (questionReqRef.current === reqId) {
          setError(err.message || 'Failed to load therapy questions.');
        }
      })
      .finally(() => {
        if (questionReqRef.current === reqId) {
          setLoadingQuestions(false);
        }
      });
  }, [therapyName]);

  const handleMarkAttendance = async (nextStatus) => {
    if (!session) return;
    setError('');
    setFeedback('');
    setUpdatingStatus(true);
    try {
      await api.markDoctorAttendance(session.id, nextStatus);
      setSession((prev) => (prev ? { ...prev, status: nextStatus } : prev));
      setFeedback(`Attendance marked ${nextStatus === 'completed' ? 'Visited' : 'Absent'}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const questions = (questionData?.questions || [])
    .filter((q) => q.isActive !== false)
    .sort((a, b) => Number(a.questionNo || 0) - Number(b.questionNo || 0));

  const ratingScale = questionData?.ratingScale || null;
  const sessionType = questionData?.sessionType || null;
  const sessionRatings = (session && ratingsBySession[session.id]) || {};

  const handleSelectRating = (questionId, score) => {
    if (!session) return;
    setFeedback('');
    setRatingsBySession((prev) => ({
      ...prev,
      [session.id]: {
        ...(prev[session.id] || {}),
        [questionId]: score
      }
    }));
  };

  const handleSaveRatings = async (e) => {
    e?.preventDefault?.();
    if (!session) return;

    const ratingsPayload = questions
      .filter((q) => sessionRatings[q.id] !== undefined && sessionRatings[q.id] !== null)
      .map((q) => ({
        questionId: Number(q.id),
        rating: Number(sessionRatings[q.id])
      }));

    if (ratingsPayload.length === 0) {
      setError('Please rate at least one question before submitting.');
      return;
    }

    const targetUserId = resolvePatientUserId(session, patientInfo, user?.id);

    setError('');
    setFeedback('');
    setSubmittingRatings(true);
    try {
      const res = await api.submitTherapyRatings({
        userId: targetUserId,
        therapy: questionData?.therapy || session.therapy_name,
        notes: assessmentNotes.trim() || 'Session completed',
        ratings: ratingsPayload
      });

      try {
        localStorage.setItem(RATINGS_STORAGE_KEY, JSON.stringify(ratingsBySession));
      } catch {
        // Ignore storage quota errors
      }
      navigate('/doctor/schedule', {
        replace: true,
        state: { feedback: res?.message || 'Ratings submitted successfully.' }
      });
    } catch (err) {
      setError(err.message || 'Failed to submit ratings.');
    } finally {
      setSubmittingRatings(false);
    }
  };

  const ratedValues = questions
    .map((q) => sessionRatings[q.id])
    .filter((v) => v !== undefined && v !== null);
  const ratedCount = ratedValues.length;
  const avgRating =
    ratedCount > 0 ? (ratedValues.reduce((sum, n) => sum + Number(n), 0) / ratedCount).toFixed(1) : null;

  const patientInfo = session
    ? patients.find(
        (p) =>
          (session.patient_id && Number(p.patient_id) === Number(session.patient_id)) ||
          (session.patient_code && p.patient_code === session.patient_code)
      )
    : null;

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(backTo)}>
          <ArrowLeft size={15} aria-hidden="true" />
          <span>{backTo === '/doctor/opd' ? 'Back to OPD' : 'Back to My Schedule'}</span>
        </button>

        {session?.status === 'scheduled' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-sm"
              disabled={updatingStatus}
              onClick={() => handleMarkAttendance('completed')}
              style={{ background: '#e9f7ef', borderColor: '#bbf7d0', color: '#15803d' }}
            >
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>Visited</span>
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={updatingStatus}
              onClick={() => handleMarkAttendance('absent')}
            >
              <ShieldAlert size={14} aria-hidden="true" />
              <span>Absent</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {loadingSession ? (
        <div className="card">
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>Loading session details...</p>
        </div>
      ) : !session ? (
        <div className="card">
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>Session details unavailable.</p>
        </div>
      ) : (
        <>
          <section className="card" aria-label="Session overview">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBlockEnd: '0.75rem' }}>
              <div>
                <h2 style={{ fontSize: '1.08rem' }}>
                  {session.patient_name}{' '}
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.92rem' }}>
                    ({session.patient_code})
                  </span>
                </h2>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBlockStart: '0.15rem' }}>
                  {sessionType?.description || `${session.therapy_name} therapy session`}
                  {sessionType?.duration_minutes ? ` · ${sessionType.duration_minutes} min` : ''}
                </div>
              </div>

              {session.status === 'completed' ? (
                <span className="badge badge-completed">
                  <CheckCircle2 size={13} aria-hidden="true" />
                  <span>Visited</span>
                </span>
              ) : (
                <StatusBadge status={session.status} />
              )}
            </div>

            <div className="detail-grid-2">
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Date &amp; Slot</div>
                <strong>
                  {formatReadableDate(session.session_date)} · {formatTime12h(session.start_time)} –{' '}
                  {formatTime12h(session.end_time)}
                </strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Therapy</div>
                <strong>{questionData?.therapy || session.therapy_name}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Phone / Age / Gender</div>
                <strong>
                  {session.patient_phone || patientInfo?.patient_phone || '—'} ·{' '}
                  {patientInfo?.age || '—'} / {patientInfo?.gender || '—'}
                </strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Booked On</div>
                <strong>{formatBookedDateTime(session.booked_at || session.created_at)}</strong>
              </div>
            </div>

            {session.notes && (
              <div style={{ marginBlockStart: '0.65rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                <strong>Notes:</strong> {session.notes}
              </div>
            )}
          </section>

          <section className="card" aria-label="Therapy assessment questions">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBlockEnd: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ClipboardList size={18} aria-hidden="true" style={{ color: 'var(--accent)' }} />
                <div>
                  <h2 style={{ fontSize: '1.02rem' }}>
                    {questionData?.therapy || session.therapy_name} Questions (
                    {questionData?.totalQuestions ?? questions.length})
                  </h2>
                  {ratingScale && (
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      Scale: {ratingScale.min} ({ratingScale.minLabel}) to {ratingScale.max} ({ratingScale.maxLabel})
                    </div>
                  )}
                </div>
              </div>

              {questions.length > 0 && (
                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent)' }}>
                  Rated: {ratedCount} / {questions.length}
                  {avgRating ? ` · Avg: ${avgRating}` : ''}
                </span>
              )}
            </div>

            {loadingQuestions ? (
              <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                Loading {session.therapy_name} questions...
              </p>
            ) : questions.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                No questions found for {session.therapy_name}.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {questions.map((q) => {
                  const min = Number(q.ratingMin ?? ratingScale?.min ?? 1);
                  const max = Number(q.ratingMax ?? ratingScale?.max ?? 10);
                  const minLabel = q.ratingMinLabel ?? ratingScale?.minLabel ?? 'Very Low';
                  const maxLabel = q.ratingMaxLabel ?? ratingScale?.maxLabel ?? 'Very High';
                  const currentRating = sessionRatings[q.id];
                  const values = Array.from({ length: Math.max(0, max - min + 1) }, (_, idx) => min + idx);

                  return (
                    <div
                      key={q.id}
                      style={{
                        padding: '0.75rem 0.9rem',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-muted)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.5rem'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                        <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {q.questionNo}. {q.question}
                        </span>
                        <span
                          style={{
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            color: currentRating !== undefined ? 'var(--accent)' : 'var(--text-muted)',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {currentRating !== undefined ? `${currentRating} / ${max}` : 'Not rated'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.38rem' }}>
                        {values.map((val) => {
                          const isSelected = currentRating === val;
                          return (
                            <button
                              key={val}
                              type="button"
                              aria-label={`Rate question ${q.questionNo} as ${val} out of ${max}`}
                              aria-pressed={isSelected}
                              onClick={() => handleSelectRating(q.id, val)}
                              style={{
                                minInlineSize: '34px',
                                blockSize: '34px',
                                paddingInline: '0.5rem',
                                borderRadius: '8px',
                                border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--border-color)'}`,
                                background: isSelected ? 'var(--accent)' : 'var(--bg-surface)',
                                color: isSelected ? '#ffffff' : 'var(--text-primary)',
                                fontSize: '0.82rem',
                                fontWeight: isSelected ? 700 : 600,
                                cursor: 'pointer'
                              }}
                            >
                              {val}
                            </button>
                          );
                        })}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        <span>
                          {min}: {minLabel}
                        </span>
                        <span>
                          {max}: {maxLabel}
                        </span>
                      </div>
                    </div>
                  );
                })}

                <form
                  onSubmit={handleSaveRatings}
                  style={{
                    marginBlockStart: '0.35rem',
                    paddingBlockStart: '0.85rem',
                    borderBlockStart: '1px solid var(--border-color)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem'
                  }}
                >
                  <div className="field">
                    <label htmlFor="assessment-notes">Session Notes</label>
                    <input
                      id="assessment-notes"
                      type="text"
                      placeholder="Session completed"
                      value={assessmentNotes}
                      onChange={(e) => setAssessmentNotes(e.target.value)}
                    />
                  </div>

                  {error && (
                    <div className="alert alert-error" role="alert" style={{ margin: 0 }}>
                      <AlertCircle size={16} aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}

                  {feedback && (
                    <div className="alert alert-success" role="status" style={{ margin: 0 }}>
                      <CheckCircle2 size={16} aria-hidden="true" />
                      <span>{feedback}</span>
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={submittingRatings}
                      onClick={() => navigate(backTo)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={submittingRatings || ratedCount === 0}
                    >
                      {submittingRatings ? 'Submitting...' : 'Submit Ratings'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
