import { useIsFocused } from 'expo-router';
import { Check, ShieldAlert, Trash2, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { errorMessage } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import type { Media } from '@/lib/types';
import { uploadUri } from '@/lib/upload';
import { useToast } from '@/providers/toast';
import { RecordingBar, useVoiceRecorder, VoiceFace, VoicePlayer, type VoiceResult } from './chat/voice';

/**
 * A voice note in a post (feed, post page, shares). Nothing is loaded until it's played, so a feed with many voice
 * posts stays light; it pauses when you leave the screen.
 */
export function PostVoice({ media, style }: { media: Media; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const [active, setActive] = useState(false);
  const focused = useIsFocused();
  const seed = media.id ?? media.url;
  const duration = media.dur ?? media.duration;
  return (
    <View style={[{ borderRadius: 16, backgroundColor: c.muted, paddingHorizontal: 12, paddingVertical: 8 }, style]}>
      {active
        ? <VoicePlayer url={media.url} duration={duration} seed={seed} mine={false} wide autoPlay paused={!focused} />
        : <VoiceFace seed={seed} mine={false} wide len={duration ?? 0} pos={0} playing={false} rate={1} onToggle={() => setActive(true)} />}
    </View>
  );
}

/** The voice note of a post being written. It stays on the phone until the post is sent. */
export type VoiceDraftState = VoiceResult & { mediaId?: string };

/** Uploads the note when the post is sent and gives back its id (a failed post doesn't upload it again). */
export async function uploadDraft(draft: VoiceDraftState | null, onUploaded: (d: VoiceDraftState) => void): Promise<string | null> {
  if (!draft) return null;
  if (draft.mediaId) return draft.mediaId;
  const m = await uploadUri(draft.uri, draft.mime, 'post', `voice.${draft.ext}`, undefined, { dur: Math.round(draft.duration * 10) / 10 });
  onUploaded({ ...draft, mediaId: m.id });
  return m.id;
}

/** Recording bar, then the finished note with a delete button. Shows nothing until a recording is started. */
export function VoiceDraft({ recording, draft, anon, onRecorded, onRemove }: {
  recording: boolean; draft: VoiceDraftState | null; anon: boolean;
  /** The recording ended: the note, or null when it was deleted, too short or couldn't start. */
  onRecorded: (r: VoiceResult | null) => void;
  onRemove: () => void;
}) {
  const { c } = useTheme();
  if (!recording && !draft) return null;
  return (
    <View style={{ marginBottom: 12, gap: 8 }}>
      {recording ? <Recorder onRecorded={onRecorded} /> : draft && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.muted, paddingLeft: 12, paddingRight: 8, paddingVertical: 6 }}>
          <View style={{ flex: 1, minWidth: 0 }}><VoicePlayer key={draft.uri} url={draft.uri} duration={draft.duration} seed={draft.uri} mine={false} wide /></View>
          <RemoveButton onPress={onRemove} />
        </View>
      )}
      {anon && <VoiceWarning />}
    </View>
  );
}

export function RemoveButton({ onPress }: { onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityLabel="Remove voice note" style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}>
      <X size={16} color={c.foreground} />
    </Pressable>
  );
}

/** Starts recording as soon as it appears; the microphone is released when it goes away. */
function Recorder({ onRecorded }: { onRecorded: (r: VoiceResult | null) => void }) {
  const { c } = useTheme();
  const toast = useToast();
  const rec = useVoiceRecorder();
  const started = useRef(false);
  const busy = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    rec.start().catch((e) => { toast(errorMessage(e), 'error'); onRecorded(null); });
    // Only once, when the bar appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const end = async (keep: boolean) => {
    if (busy.current || !rec.recording) return;
    busy.current = true;
    const r = await rec.stop().catch(() => null);
    if (keep && !r) toast('That was too short. Hold on a little longer.');
    onRecorded(keep ? r : null);
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.muted, padding: 6 }}>
      <Pressable onPress={() => void end(false)} accessibilityLabel="Delete recording" style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
        <Trash2 size={20} color={c.destructive} />
      </Pressable>
      <RecordingBar seconds={rec.seconds} levels={rec.levels} max={rec.max} />
      <Pressable onPress={() => void end(true)} accessibilityLabel="Finish recording" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
        <Check size={20} color="#fff" />
      </Pressable>
    </View>
  );
}

/** Anonymous hides the name, not the voice. */
export function VoiceWarning() {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6, borderRadius: 8, backgroundColor: c.warning + '1a', paddingHorizontal: 12, paddingVertical: 8 }}>
      <ShieldAlert size={14} color={c.warning} style={{ marginTop: 1 }} />
      <Text style={{ flex: 1, fontSize: 12, lineHeight: 17, color: c.foreground }}>
        Your name stays hidden, but <Text style={{ fontWeight: '700' }}>people who know you may recognise your voice</Text>. It isn&apos;t changed or disguised.
      </Text>
    </View>
  );
}
