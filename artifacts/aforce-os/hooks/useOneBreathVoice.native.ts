import React from 'react';
import { AppState, Platform } from 'react-native';
import { ExpoSpeechRecognitionModule as speech } from 'expo-speech-recognition';
import { captureScope, isScopeCurrent } from '@/services/scopedWriteQueue';
import { getScopeState, subscribeScopeState } from '@/services/userScope';
import { micLevelFromVolume } from '@/utils/oneBreath/orbMotion';

/** Somewhere to put the live microphone level, 0 to 1. A Reanimated shared value fits. */
export type VoiceLevelSink = { value: number };

/** One bounded, on-device capture. No audio file, network fallback, or canonical write. */
/** `final` is true on the recognizer's last result; `confidence` is 0–1 when the
 * platform reports one (it is omitted when unavailable). */
export type VoiceTranscriptInfo = { final: boolean; confidence?: number };

/** Pass `level` to receive the recogniser's real input level while it listens; it is 0 at every other time. */
export function useOneBreathVoice(onTranscript: (text: string, info: VoiceTranscriptInfo) => void, level?: VoiceLevelSink) {
  const [busy, setBusy] = React.useState(false);
  const [listening, setListening] = React.useState(false);
  const [error, setError] = React.useState('');
  const active = React.useRef(false);
  const session = React.useRef(0);
  const started = React.useRef(false);
  const draining = React.useRef(false);
  const permissionPending = React.useRef(false);
  const appState = React.useRef(AppState.currentState ?? 'active');
  const resumeAfterPermission = React.useRef<null | (() => void)>(null);
  const mounted = React.useRef(true);
  const token = React.useRef(captureScope());
  const callback = React.useRef(onTranscript); callback.current = onTranscript;
  const sink = React.useRef(level); sink.current = level;
  const silence = () => { if (sink.current) sink.current.value = 0; };
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const available = Platform.OS === 'ios' && speech.isRecognitionAvailable() && speech.supportsOnDeviceRecognition();
  const clearTimer = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  const cancel = React.useCallback(() => {
    session.current += 1; active.current = false; permissionPending.current = false; resumeAfterPermission.current = null; clearTimer();
    if (started.current) { draining.current = true; speech.abort(); }
    silence();
    if (mounted.current) { setBusy(false); setListening(false); }
  }, []);
  React.useEffect(() => {
    mounted.current = true;
    const valid = () => active.current && mounted.current && isScopeCurrent(token.current) && getScopeState().status === 'AUTHENTICATED';
    const subscriptions = [
      speech.addListener('start', () => { if (valid()) setListening(true); else cancel(); }),
      speech.addListener('result', (event) => {
        if (!valid()) return;
        const text = (event.results[0]?.transcript ?? '').slice(0, 160);
        // An empty interim/final result is not a request to erase a draft.
        const reported = event.results[0]?.confidence;
        if (text.trim()) callback.current(text, { final: event.isFinal === true, ...(event.isFinal === true && typeof reported === 'number' && reported >= 0 ? { confidence: reported } : {}) });
      }),
      // The level is what the microphone reports, and only while this capture is live.
      speech.addListener('volumechange', (event) => { if (sink.current) sink.current.value = valid() ? micLevelFromVolume(event.value) : 0; }),
      speech.addListener('error', (event) => {
        silence();
        if (!valid()) return;
        setError(event.error === 'not-allowed' ? 'Microphone access is off. You can type your moment instead.' : 'Voice capture stopped. Review the words below or type your moment.');
        active.current = false; draining.current = started.current; clearTimer(); setBusy(false); setListening(false);
      }),
      speech.addListener('end', () => { silence(); draining.current = false; started.current = false; active.current = false; clearTimer(); if (mounted.current) { setBusy(false); setListening(false); } }),
    ];
    const app = AppState.addEventListener('change', (state) => {
      appState.current = state;
      if (state === 'active') {
        const resume = resumeAfterPermission.current;
        resumeAfterPermission.current = null;
        resume?.();
      } else if (state === 'background' || !permissionPending.current) cancel();
    });
    const unsubscribe = subscribeScopeState(() => { if (!isScopeCurrent(token.current)) cancel(); });
    return () => { mounted.current = false; cancel(); subscriptions.forEach((s) => s.remove()); app.remove(); unsubscribe(); };
  }, [cancel]);
  const start = async () => {
    if (active.current || !available) return;
    if (draining.current) { setError('Voice is finishing. Try again in a moment or type instead.'); return; }
    if (getScopeState().status !== 'AUTHENTICATED') return;
    const attempt = ++session.current;
    token.current = captureScope(); active.current = true; setBusy(true); setError('');
    try {
      permissionPending.current = true;
      const permission = await speech.requestMicrophonePermissionsAsync();
      if (attempt !== session.current || !active.current || !mounted.current || !isScopeCurrent(token.current)) return;
      if (!permission.granted) { cancel(); setError('Microphone access is off. You can type your moment instead.'); return; }
      const begin = () => {
        if (attempt !== session.current || !active.current || !mounted.current || !isScopeCurrent(token.current)) return;
        permissionPending.current = false;
        try {
          started.current = true;
          speech.start({ lang: 'en-US', interimResults: true, continuous: false, maxAlternatives: 1, requiresOnDeviceRecognition: true, addsPunctuation: true, recordingOptions: { persist: false }, ...(sink.current ? { volumeChangeEventOptions: { enabled: true, intervalMillis: 60 } } : {}) });
          timer.current = setTimeout(() => { speech.stop(); }, 30_000);
        } catch { started.current = false; cancel(); setError('On-device voice is unavailable. Type your moment instead.'); }
      };
      if (appState.current === 'active') begin();
      else resumeAfterPermission.current = begin;
    } catch { if (attempt !== session.current) return; started.current = false; cancel(); if (mounted.current) setError('On-device voice is unavailable. Type your moment instead.'); }
  };
  const stop = () => { if (!started.current) { cancel(); return; } if (active.current) { clearTimer(); speech.stop(); silence(); setListening(false); } };
  return { available, busy, listening, error, start, stop, cancel };
}
