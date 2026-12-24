import { useEffect, useRef, useState } from 'react';
import { AlertCircle, FileAudio, Play, X } from 'lucide-react';
import { getSessionAppointmentId, normalizeAudioUrl } from '../utils/sessionAnswers';

export default function SessionAudioPlayer({ src, autoPlay = false }) {
  const normalizedSrc = normalizeAudioUrl(src);
  const [playableSrc, setPlayableSrc] = useState(normalizedSrc);
  const [loadError, setLoadError] = useState('');
  const triedAuthFetchRef = useRef(false);
  const objectUrlRef = useRef('');

  const revokeObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = '';
    }
  };

  const fetchWithAuth = async (targetUrl) => {
    const token = localStorage.getItem('hms_token');
    if (!token) {
      setLoadError('Unable to load audio recording.');
      return;
    }

    try {
      const res = await fetch(targetUrl, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const blob = await res.blob();
      revokeObjectUrl();
      const objUrl = URL.createObjectURL(blob);
      objectUrlRef.current = objUrl;
      setPlayableSrc(objUrl);
      setLoadError('');
    } catch {
      setLoadError('Unable to play this audio recording.');
    }
  };

  useEffect(() => {
    revokeObjectUrl();
    triedAuthFetchRef.current = false;
    setLoadError('');

    if (!normalizedSrc) {
      setPlayableSrc('');
      return undefined;
    }

    const isProtectedApiRoute =
      normalizedSrc.startsWith('/api/') || normalizedSrc.includes('/api/');
    if (isProtectedApiRoute && localStorage.getItem('hms_token')) {
      triedAuthFetchRef.current = true;
      fetchWithAuth(normalizedSrc);
    } else {
      setPlayableSrc(normalizedSrc);
    }

    return () => {
      revokeObjectUrl();
    };
  }, [normalizedSrc]);

  if (!normalizedSrc) return null;

  const handleAudioError = () => {
    if (!triedAuthFetchRef.current && localStorage.getItem('hms_token')) {
      triedAuthFetchRef.current = true;
      fetchWithAuth(normalizedSrc);
    } else {
      setLoadError('Unable to play this audio recording.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      {playableSrc && (
        <audio
          key={playableSrc}
          controls
          autoPlay={autoPlay}
          preload="metadata"
          src={playableSrc}
          onError={handleAudioError}
          style={{ inlineSize: '100%' }}
        >
          Your browser does not support audio playback.
        </audio>
      )}
      {loadError && (
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.8rem',
            color: 'var(--danger)'
          }}
          role="alert"
        >
          <AlertCircle size={14} aria-hidden="true" />
          <span>{loadError}</span>
        </div>
      )}
    </div>
  );
}

export function RecordingPlayButton({ row, recording, activeAudio, onToggle }) {
  if (!recording?.url) {
    return <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>—</span>;
  }

  const apptId = getSessionAppointmentId(row);
  const isPlaying = Boolean(activeAudio && String(activeAudio.id) === String(apptId));

  return (
    <button
      type="button"
      className="btn btn-sm"
      onClick={() =>
        onToggle(
          isPlaying
            ? null
            : {
                id: apptId,
                url: recording.url,
                filename: recording.filename,
                patientName: row.patient_name,
                doctorName: row.doctor_name,
                therapyName: row.therapy_name || row.session_type_name
              }
        )
      }
      style={{
        background: isPlaying ? 'var(--accent)' : 'var(--accent-soft)',
        borderColor: 'var(--accent-border)',
        color: isPlaying ? '#ffffff' : 'var(--accent)',
        minBlockSize: '30px',
        padding: '0.2rem 0.6rem',
        whiteSpace: 'nowrap'
      }}
    >
      <Play size={13} aria-hidden="true" />
      <span>{isPlaying ? 'Playing' : 'Play'}</span>
    </button>
  );
}

export function SessionAudioBanner({ activeAudio, onClose }) {
  if (!activeAudio) return null;

  return (
    <div
      role="region"
      aria-label="Session recording player"
      style={{
        marginBlockEnd: '0.9rem',
        padding: '0.75rem 0.9rem',
        borderRadius: 'var(--radius-sm)',
        border: '1px solid var(--border-color)',
        background: 'var(--bg-muted)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem'
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.6rem',
          flexWrap: 'wrap'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.86rem', flexWrap: 'wrap' }}>
          <FileAudio size={16} aria-hidden="true" style={{ color: 'var(--accent)' }} />
          <strong>{activeAudio.patientName}</strong>
          {activeAudio.therapyName && (
            <span style={{ color: 'var(--text-secondary)' }}>· {activeAudio.therapyName}</span>
          )}
          {activeAudio.doctorName && (
            <span style={{ color: 'var(--text-muted)' }}>({activeAudio.doctorName})</span>
          )}
          {activeAudio.filename && (
            <span style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>
              — {activeAudio.filename}
            </span>
          )}
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          aria-label="Close recording player"
          onClick={onClose}
        >
          <X size={14} aria-hidden="true" />
          <span>Close</span>
        </button>
      </div>
      <SessionAudioPlayer src={activeAudio.url} autoPlay />
    </div>
  );
}
