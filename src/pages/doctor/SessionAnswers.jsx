import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ClipboardList,
  FileAudio,
  Star
} from 'lucide-react';
import { api } from '../../services/api';
import SessionAudioPlayer from '../../components/SessionAudioPlayer';
import { extractRecordingInfo } from '../../utils/sessionAnswers';
import { formatBookedDateTime } from '../../utils/time';

function formatFileSize(bytes) {
  const n = Number(bytes || 0);
  if (!n) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export default function SessionAnswersPage({ backTo = '/doctor/schedule' }) {
  const { sessionId } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [selectedSubIdx, setSelectedSubIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setSelectedSubIdx(0);

    api
      .getSessionAnswers(sessionId)
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load assessment answers.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sessionId]);

  const submissions = Array.isArray(data?.submissions) ? data.submissions : [];
  const activeSub = submissions[selectedSubIdx] || null;

  const patientName = activeSub?.patientName || data?.patientName || 'Patient';
  const patientCode = activeSub?.patientCode || data?.patientCode || '';
  const therapy = activeSub?.therapy || data?.therapy || '';
  const submissionId = activeSub?.submissionId || data?.submissionId || '';
  const userName = activeSub?.userName || data?.userName || '—';
  const createdAt = activeSub?.createdAt || data?.createdAt || '';
  const notes = activeSub?.notes ?? data?.notes ?? '';
  const recording = extractRecordingInfo(activeSub) || extractRecordingInfo(data);
  const rawQuestions = activeSub?.questions || activeSub?.ratings || data?.questions || [];
  const questions = [...rawQuestions].sort(
    (a, b) => Number(a.questionNo || 0) - Number(b.questionNo || 0)
  );
  const totalQuestions = data?.totalQuestions ?? questions.length;
  const ratedCount = activeSub?.ratedCount ?? data?.ratedCount ?? questions.length;
  const averageRating = activeSub?.averageRating ?? data?.averageRating ?? null;
  const audioSrc = recording?.url || '';
  const hasContent = Boolean(data && (questions.length > 0 || audioSrc || submissions.length > 0));

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => navigate(backTo)}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>{backTo === '/admin/reports' ? 'Back to Reports' : 'Back to My Schedule'}</span>
        </button>

        {submissions.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            {submissions.map((sub, idx) => (
              <button
                key={sub.id || sub.submissionId || idx}
                type="button"
                className={`session-filter-pill${idx === selectedSubIdx ? ' active' : ''}`}
                style={{ flexDirection: 'row', alignItems: 'center', padding: '0.28rem 0.65rem' }}
                onClick={() => setSelectedSubIdx(idx)}
              >
                <span style={{ fontWeight: 700, fontSize: '0.78rem' }}>
                  Submission #{idx + 1}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="card">
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>Loading submitted answers...</p>
        </div>
      ) : !hasContent ? (
        <div className="card">
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>
            No assessment answers or recording submitted for this session yet.
          </p>
        </div>
      ) : (
        <>
          <section className="card" aria-label="Assessment summary">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', flexWrap: 'wrap', marginBlockEnd: '0.8rem' }}>
              <div>
                <h2 style={{ fontSize: '1.08rem' }}>
                  {patientName}{' '}
                  {patientCode && (
                    <span style={{ color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.92rem' }}>
                      ({patientCode})
                    </span>
                  )}
                </h2>
                {submissionId && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBlockStart: '0.15rem' }}>
                    Submission ID: {submissionId}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                {therapy && (
                  <span className="badge badge-scheduled">{therapy}</span>
                )}
                {averageRating !== null && (
                  <span className="badge badge-completed">
                    <Star size={13} aria-hidden="true" />
                    <span>Avg: {averageRating} / 10</span>
                  </span>
                )}
              </div>
            </div>

            <div className="detail-grid-2">
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Assessed By</div>
                <strong>{userName}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Submitted On</div>
                <strong>{createdAt ? formatBookedDateTime(createdAt) : '—'}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Rated Questions</div>
                <strong>
                  {ratedCount} / {totalQuestions}
                </strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Notes</div>
                <span>{notes || '—'}</span>
              </div>
            </div>
          </section>

          {audioSrc && (
            <section className="card" aria-label="Session audio recording">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', marginBlockEnd: '0.55rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <FileAudio size={18} aria-hidden="true" style={{ color: 'var(--accent)' }} />
                  <strong style={{ fontSize: '0.95rem' }}>Session Recording</strong>
                </div>
                {(recording?.filename || recording?.size) && (
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    {recording.filename}
                    {recording.size ? ` · ${formatFileSize(recording.size)}` : ''}
                  </span>
                )}
              </div>
              <SessionAudioPlayer src={audioSrc} />
            </section>
          )}

          {questions.length > 0 && (
            <section className="card" aria-label="Submitted question answers">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', flexWrap: 'wrap', marginBlockEnd: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ClipboardList size={18} aria-hidden="true" style={{ color: 'var(--accent)' }} />
                <h2 style={{ fontSize: '1.02rem' }}>
                  {therapy} Answers ({questions.length})
                </h2>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
              {questions.map((q) => {
                const min = Number(q.ratingMin ?? 1);
                const max = Number(q.ratingMax ?? 10);
                const score = Number(q.rating ?? q.answer ?? 0);
                const values = Array.from({ length: Math.max(0, max - min + 1) }, (_, idx) => min + idx);

                return (
                  <div
                    key={q.id || q.questionId || q.questionNo}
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
                          fontSize: '0.82rem',
                          fontWeight: 700,
                          color: 'var(--accent)',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {score} / {max}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.38rem' }} aria-label={`Rating ${score} out of ${max}`}>
                      {values.map((val) => {
                        const isSelected = val === score;
                        return (
                          <span
                            key={val}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              minInlineSize: '34px',
                              blockSize: '34px',
                              paddingInline: '0.5rem',
                              borderRadius: '8px',
                              border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--border-color)'}`,
                              background: isSelected ? 'var(--accent)' : 'var(--bg-surface)',
                              color: isSelected ? '#ffffff' : 'var(--text-muted)',
                              fontSize: '0.82rem',
                              fontWeight: isSelected ? 700 : 600
                            }}
                          >
                            {val}
                          </span>
                        );
                      })}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      <span>
                        {min}: {q.ratingMinLabel || 'Very Low'}
                      </span>
                      <span>
                        {max}: {q.ratingMaxLabel || 'Very High'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
          )}
        </>
      )}
    </>
  );
}
